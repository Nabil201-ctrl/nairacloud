import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { AppError } from '@nairacloud/common';
import { PaystackClient } from './paystack.client';

function makeClient(secret: string): PaystackClient {
  return new PaystackClient({
    get: (k: string) => (k === 'PAYSTACK_SECRET_KEY' ? secret : ''),
  } as unknown as ConfigService);
}

function paystackError(status: number, message: string) {
  return {
    isAxiosError: true,
    message: `Request failed with status code ${status}`,
    response: { status, data: { status: false, message } },
  };
}

describe('PaystackClient.verifySignature', () => {
  const secret = 'sk_test_unit';
  const client = makeClient(secret);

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

describe('PaystackClient.initialize', () => {
  const params = {
    email: 'payer@example.com',
    amountKobo: 350_000,
    reference: 'nc-test-ref',
  };

  it('returns PAYMENTS_NOT_CONFIGURED instead of calling Paystack with the placeholder key', async () => {
    const client = makeClient('sk_test_xxx');
    const http = (client as unknown as { http: { post: jest.Mock } }).http;
    const post = jest.spyOn(http, 'post');

    await expect(client.initialize(params)).rejects.toMatchObject({
      code: 'PAYMENTS_NOT_CONFIGURED',
      status: 503,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('turns a 401 Invalid key response into an actionable provider-auth error', async () => {
    const client = makeClient('sk_test_revoked');
    const http = (client as unknown as { http: { post: jest.Mock } }).http;
    jest.spyOn(http, 'post').mockRejectedValue(paystackError(401, 'Invalid key'));

    const error = await client.initialize(params).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: 'PAYMENT_PROVIDER_AUTH', status: 502 });
    expect((error as AppError).message).not.toContain('Invalid key');
  });

  it('surfaces a 4xx provider validation message to the payer', async () => {
    const client = makeClient('sk_test_valid');
    const http = (client as unknown as { http: { post: jest.Mock } }).http;
    jest.spyOn(http, 'post').mockRejectedValue(paystackError(400, 'Invalid amount passed'));

    await expect(client.initialize(params)).rejects.toMatchObject({
      code: 'PAYMENT_REJECTED',
      message: 'Invalid amount passed',
      status: 400,
    });
  });

  it('rejects non-integer kobo amounts before hitting the network', async () => {
    const client = makeClient('sk_test_valid');
    const http = (client as unknown as { http: { post: jest.Mock } }).http;
    const post = jest.spyOn(http, 'post');

    await expect(client.initialize({ ...params, amountKobo: 100.5 })).rejects.toMatchObject({
      code: 'INVALID_AMOUNT',
      status: 400,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('omits callback_url when no frontend URL is configured', async () => {
    const client = makeClient('sk_test_valid');
    const http = (client as unknown as { http: { post: jest.Mock } }).http;
    const post = jest.spyOn(http, 'post').mockResolvedValue({
      data: {
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/x',
          access_code: 'ac',
          reference: 'ref',
        },
      },
    });

    await client.initialize(params);

    const body = post.mock.calls[0][1] as Record<string, unknown>;
    expect('callback_url' in body).toBe(false);
    expect(body).toMatchObject({ amount: 350_000, currency: 'NGN' });
  });
});
