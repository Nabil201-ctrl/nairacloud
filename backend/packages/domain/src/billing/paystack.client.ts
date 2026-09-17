import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { hmacSha512Hex, timingSafeEqualStr } from '@nairacloud/common';

export type PaystackInitializeResponse = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export type PaystackChargeAuthResponse = {
  status: boolean;
  message: string;
  data: {
    status: string;
    reference: string;
    amount: number;
    authorization?: { authorization_code: string };
  };
};

export type PaystackVerifyResult = {
  status: string;
  amount: number;
  currency?: string;
  channel?: string;
  paid_at?: string;
  fees?: number;
  reference: string;
  authorization?: {
    authorization_code: string;
    last4: string;
    card_type: string;
    bank: string;
    exp_month: string;
    exp_year: string;
    reusable: boolean;
  };
  customer?: { email: string };
  metadata?: Record<string, unknown>;
};

@Injectable()
export class PaystackClient {
  private readonly http: AxiosInstance;
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.get<string>('PAYSTACK_SECRET_KEY', '');
    this.http = axios.create({
      baseURL: 'https://api.paystack.co',
      headers: {
        Authorization: `Bearer ${this.secret}`,
        'Content-Type': 'application/json',
      },
      timeout: 20_000,
    });
  }

  verifySignature(rawBody: Buffer | string, signature: string | undefined): boolean {
    if (!signature) return false;
    const secret =
      process.env.PAYSTACK_WEBHOOK_SECRET || this.secret;
    const computed = hmacSha512Hex(secret, rawBody);
    return timingSafeEqualStr(computed, signature);
  }

  async initialize(params: {
    email: string;
    amountKobo: number;
    reference: string;
    callbackUrl?: string;
    metadata?: Record<string, unknown>;
    channels?: Array<'card' | 'bank' | 'ussd' | 'bank_transfer' | 'qr' | 'mobile_money'>;
  }): Promise<PaystackInitializeResponse> {
    const { data } = await this.http.post('/transaction/initialize', {
      email: params.email,
      amount: params.amountKobo,
      reference: params.reference,
      currency: 'NGN',
      callback_url: params.callbackUrl,
      metadata: params.metadata,
      channels: params.channels ?? ['card', 'bank', 'ussd', 'bank_transfer'],
    });
    if (!data.status) {
      throw new Error(data.message ?? 'Paystack initialize failed');
    }
    return data.data as PaystackInitializeResponse;
  }

  async verify(reference: string): Promise<PaystackVerifyResult> {
    const { data } = await this.http.get(`/transaction/verify/${encodeURIComponent(reference)}`);
    return data.data as PaystackVerifyResult;
  }

  async chargeAuthorization(params: {
    email: string;
    amountKobo: number;
    authorizationCode: string;
    reference: string;
  }): Promise<PaystackChargeAuthResponse> {
    const { data } = await this.http.post('/transaction/charge_authorization', {
      email: params.email,
      amount: params.amountKobo,
      authorization_code: params.authorizationCode,
      reference: params.reference,
      currency: 'NGN',
    });
    return data as PaystackChargeAuthResponse;
  }
}
