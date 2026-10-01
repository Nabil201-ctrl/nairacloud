import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostHog } from 'posthog-node';

@Injectable()
export class PostHogService implements OnModuleInit, OnModuleDestroy {
  private client!: PostHog;

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    const apiKey = this.configService.get<string>('POSTHOG_API_KEY');
    const host = this.configService.get<string>('POSTHOG_HOST') || 'https://us.i.posthog.com';

    if (apiKey && !apiKey.includes('xxxx')) {
      this.client = new PostHog(apiKey, {
        host,
        enableExceptionAutocapture: true,
      });
    }
  }

  onModuleDestroy() {
    if (this.client) {
      this.client.shutdown();
    }
  }

  getClient(): PostHog | undefined {
    return this.client;
  }

  capture(event: string, properties?: Record<string, any>) {
    if (!this.client) return;
    this.client.capture({
      event,
      distinctId: properties?.distinctId || 'system',
      properties,
    });
  }

  captureError(error: Error, context?: Record<string, any>) {
    if (!this.client) return;
    this.client.captureException(error, context?.distinctId as string | undefined, context);
  }
}
