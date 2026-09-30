declare module 'posthog-node/nestjs' {
  import type { NestInterceptor } from '@nestjs/common';
  import type { PostHog } from 'posthog-node';

  export interface ExceptionCaptureOptions {
    minStatusToCapture?: number;
  }

  export interface PostHogInterceptorOptions {
    captureExceptions?: boolean | ExceptionCaptureOptions;
  }

  export class PostHogInterceptor implements NestInterceptor {
    constructor(posthog: PostHog, options?: PostHogInterceptorOptions);
    intercept(...args: any[]): any;
  }
}
