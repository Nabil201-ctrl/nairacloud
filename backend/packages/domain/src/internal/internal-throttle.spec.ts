import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AgentHmacGuard } from './agent-hmac.guard';
import { InternalController } from './internal.controller';

describe('authenticated internal traffic', () => {
  it('exempts the machine API from the general throttle and retains its HMAC guard', () => {
    expect(Reflect.getMetadata('THROTTLER:SKIPdefault', InternalController)).toBe(true);
    expect(Reflect.getMetadata(GUARDS_METADATA, InternalController)).toContain(AgentHmacGuard);
  });
});
