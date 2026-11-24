import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ApiCookieAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { Request } from 'express';
import {
  AppError,
  CurrentUser,
  Idempotent,
  JOBS,
  PaginationQueryDto,
  Public,
  QUEUES,
  SkipCsrf,
  type AuthenticatedUser,
} from '@nairacloud/common';
import { BillingService } from './billing.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { InvoicesService } from '../invoices/invoices.service';

class CheckoutDto {
  @IsString()
  instanceId!: string;
}

class VerifyCheckoutDto {
  @IsString()
  reference!: string;
}

class UpdateSubDto {
  @IsOptional()
  @IsString()
  action?: 'cancel' | 'upgrade' | 'downgrade';
  @IsOptional()
  @IsString()
  planId?: string;
}

@ApiTags('Billing')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly subscriptions: SubscriptionsService,
    private readonly invoices: InvoicesService,
    @InjectQueue(QUEUES.BILLING) private readonly billingQueue: Queue,
  ) {}

  @Post('checkout')
  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Idempotent({
    keyGenerator: (req, body) => `checkout:v4:${req.user?.id}:${body?.instanceId}`,
    ttlSeconds: 10 * 60,
  })
  @ApiOperation({
    summary: 'Payments are currently disabled.',
  })
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutDto) {
    throw new AppError('PAYMENTS_DISABLED', 'Payments are currently disabled.', 403);
  }

  @Post('checkout/verify')
  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Idempotent({
    keyGenerator: (req, body) => `verify:${body?.reference}`,
    ttlSeconds: 3600,
  })
  @ApiOperation({
    summary: 'Payments are currently disabled.',
  })
  async verifyCheckout(@Body() dto: VerifyCheckoutDto) {
    throw new AppError('PAYMENTS_DISABLED', 'Payments are currently disabled.', 403);
  }

  @Public()
  @SkipCsrf()
  @Idempotent({
    keyGenerator: (req) =>
      `webhook:${req.headers['x-paystack-signature']}:${JSON.stringify(req.body?.data?.reference)}`,
    ttlSeconds: 3600,
  })
  @Post('webhooks/paystack')
  @ApiExcludeEndpoint()
  @ApiOperation({
    summary: 'Payments are currently disabled.',
  })
  webhooks(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-paystack-signature') signature?: string,
  ) {
    throw new AppError('PAYMENTS_DISABLED', 'Payments are currently disabled.', 403);
  }

  /**
   * Manual retry: user clicks "Payment verified" on the dashboard and we
   * re-verify the Paystack reference. This is a safety net for the case where
   * the Paystack webhook was delayed/lost and the instance is stuck in CREATING.
   */
  @Public()
  @SkipCsrf()
  @Idempotent({
    keyGenerator: (req, body) => `retry:${body?.reference}`,
    ttlSeconds: 3600,
  })
  @Post('paystack/retry')
  @ApiOperation({
    summary:
      'Re-verify a Paystack payment reference. Triggers provisioning if the payment is confirmed.',
  })
  async retryPayment(@Body('reference') reference: string) {
    throw new AppError('PAYMENTS_DISABLED', 'Payments are currently disabled.', 403);
  }

  @Get('subscriptions')
  @ApiCookieAuth('access-cookie')
  listSubs(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptions.listForUser(user.id);
  }

  @Patch('subscriptions/:id')
  @ApiCookieAuth('access-cookie')
  updateSub(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateSubDto,
  ) {
    return this.subscriptions.update(user.id, id, dto);
  }

  @Get('invoices')
  @ApiCookieAuth('access-cookie')
  listInvoices(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.invoices.listForUser(user.id, q.page, q.limit);
  }

  @Get('invoices/:id')
  @ApiCookieAuth('access-cookie')
  @ApiOperation({ summary: 'Invoice details (ownership-scoped)' })
  getInvoice(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.invoices.getForUser(user.id, id);
  }

  @Get('invoices/:id/pdf')
  @ApiCookieAuth('access-cookie')
  invoicePdf(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.invoices.pdf(user.id, id);
  }

  @Get('payment-methods')
  @ApiCookieAuth('access-cookie')
  methods(@CurrentUser() user: AuthenticatedUser) {
    return this.billing.listPaymentMethods(user.id);
  }

  @Post('payment-methods')
  @ApiCookieAuth('access-cookie')
  addMethod() {
    return this.billing.addPaymentMethodPlaceholder();
  }

  @Delete('payment-methods/:id')
  @ApiCookieAuth('access-cookie')
  delMethod(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.billing.deletePaymentMethod(user.id, id);
  }
}
