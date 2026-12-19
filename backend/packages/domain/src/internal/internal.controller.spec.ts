import { InstanceModel, NodeModel, PlanModel } from '@nairacloud/mongoose';
import { createHash } from 'node:crypto';
import { InternalController } from './internal.controller';

function controllerWith(
  configValues: Record<string, string>,
  platformPartner: Record<string, unknown> = {},
) {
  return new InternalController(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { get: (key: string) => configValues[key] } as never,
    platformPartner as never,
  );
}

describe('InternalController platform health', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reports compute availability from placeable nodes only', async () => {
    jest.spyOn(PlanModel, 'countDocuments').mockResolvedValue(2 as never);
    jest.spyOn(InstanceModel, 'countDocuments').mockResolvedValue(3 as never);
    const nodeQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { status: 'ONLINE', lastHeartbeatAt: new Date() },
        { status: 'ONLINE', lastHeartbeatAt: new Date(Date.now() - 10 * 60_000) },
        { status: 'DEGRADED', lastHeartbeatAt: new Date() },
      ]),
    };
    jest.spyOn(NodeModel, 'find').mockReturnValue(nodeQuery as never);
    const controller = controllerWith({
      DEPLOGRAM_PLATFORM_PROVISIONING_ENABLED: 'true',
      DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform',
    });

    await expect(controller.platformHealth()).resolves.toEqual({
      ok: true,
      provisioningEnabled: true,
      plans: 2,
      instances: 3,
      onlineNodes: 1,
      computeAvailable: true,
    });
  });

  it('reports no compute when every node is offline or degraded', async () => {
    jest.spyOn(PlanModel, 'countDocuments').mockResolvedValue(2 as never);
    jest.spyOn(InstanceModel, 'countDocuments').mockResolvedValue(0 as never);
    const nodeQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { status: 'OFFLINE', lastHeartbeatAt: new Date() },
        { status: 'DEGRADED', lastHeartbeatAt: new Date() },
      ]),
    };
    jest.spyOn(NodeModel, 'find').mockReturnValue(nodeQuery as never);
    const controller = controllerWith({
      DEPLOGRAM_PLATFORM_PROVISIONING_ENABLED: 'true',
      DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform',
    });

    await expect(controller.platformHealth()).resolves.toMatchObject({
      onlineNodes: 0,
      computeAvailable: false,
    });
  });

  it('ensures the platform partner record before provisioning an instance', async () => {
    const workspaceId = 'workspace_alpha';
    const organizationId = `dplg_${createHash('sha256').update(workspaceId).digest('hex').slice(0, 40)}`;
    const ensureConfigured = jest.fn().mockResolvedValue('partner_platform');
    const create = jest.fn().mockResolvedValue({ id: 'guest_1' });
    const controller = new InternalController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { create } as never,
      {
        get: (key: string) => ({
          DEPLOGRAM_PLATFORM_PROVISIONING_ENABLED: 'true',
          DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform',
        })[key],
      } as never,
      { ensureConfigured } as never,
    );

    await controller.createPlatformInstance(workspaceId, organizationId, {
      planId: 'plan_free',
      image: 'ubuntu-22.04',
    });

    expect(ensureConfigured).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      workspaceId,
      'partner_platform',
      expect.objectContaining({ planId: 'plan_free', image: 'ubuntu-22.04' }),
      workspaceId,
      'partner_token',
    );
  });
});
