import { JOBS } from '@nairacloud/common';
import { BillingController } from './billing.controller';

describe('BillingController.verifyCheckout', () => {
  it('enqueues verify-payment with a BullMQ-safe jobId (no colon)', async () => {
    const billingQueue = { add: jest.fn().mockResolvedValue({ id: 'x' }) };
    const controller = new BillingController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      billingQueue as never,
    );

    const reference = 'nc_ff11d8034852e85e2f6deda5';
    const res = await controller.verifyCheckout({ reference });

    expect(res).toEqual({ queued: true, reference });
    expect(billingQueue.add).toHaveBeenCalledWith(
      JOBS.VERIFY_PAYMENT,
      { reference },
      expect.objectContaining({ jobId: `verify-${reference}` }),
    );
    const opts = billingQueue.add.mock.calls[0][2];
    expect(opts.jobId).not.toContain(':');
  });
});
