import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AppError } from '@nairacloud/common';

/**
 * Verifies Cloudflare Turnstile tokens.
 *
 * Site key goes in the frontend widget; secret key verifies the token
 * server-side against https://challenges.cloudflare.com/turnstile/v0/siteverify.
 *
 * Set CLOUDFLARE_TURNSTILE_SECRET_KEY in the backend env. When unset,
 * verification is skipped (dev / not-yet-configured).
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secretKey: string | undefined;

  constructor(config: ConfigService) {
    this.secretKey = config.get<string>('CLOUDFLARE_TURNSTILE_SECRET_KEY');
  }

  async verify(token: string | undefined, remoteIp?: string): Promise<boolean> {
    if (!this.secretKey) {
      this.logger.warn('CLOUDFLARE_TURNSTILE_SECRET_KEY not set — skipping Turnstile verification');
      return true;
    }
    if (!token) {
      return false;
    }

    try {
      const { data } = await axios.post<{
        success: boolean;
        challenge_ts?: string;
        hostname?: string;
        'error-codes'?: string[];
      }>('https://challenges.cloudflare.com/turnstile/v0/siteverify', null, {
        params: {
          secret: this.secretKey,
          response: token,
          ...(remoteIp ? { remoteip: remoteIp } : {}),
        },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      return data.success === true;
    } catch (err) {
      this.logger.error(`Turnstile verification failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  requireVerified(token: string | undefined, remoteIp?: string): void {
    if (!token) {
      throw new AppError('TURNSTILE_REQUIRED', 'Bot verification is required', 400);
    }
    // Async verification happens in the controller; this is a sync guard
    // for the "token present" check. The actual async verify is called
    // explicitly in each endpoint.
  }
}
