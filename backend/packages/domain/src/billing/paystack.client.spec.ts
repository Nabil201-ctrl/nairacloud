import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { PaystackClient } from './paystack.client';

describe('PaystackClient.verifySignature', () => {
  const secret = 'sk_test_unit';
  const client = new PaystackClient({
    get: (k: string) => (k === 'PAYSTACK_SECRET_KEY' ? secret : ''),
  } as unknown as ConfigService);

  it('accepts a valid HMAC SHA512 signature', () => {
    const raw = Buffer.from('{"event":"charge.success"}');
    const sig = createHmac('sha512', secret).update(raw).digest('hex');
    expect(client.verifySignature(raw, sig)).toBe(true);
  });

  it('rejects a tampered signature', () => {
    const raw = Buffer.from('{"event":"charge.success"}');
    expect(client.verifySignature(raw, 'deadbeef')).toBe(false);
    expect(client.verifySignature(raw, undefined)).toBe(false);
  });
});
