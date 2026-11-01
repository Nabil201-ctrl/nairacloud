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
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Request } from 'express';
import {
  AppError,
  CurrentUser,
  JOBS,
  MIN_WALLET_FUND_NGN,
  PaginationQueryDto,
  Public,
  QUEUES,
  SkipCsrf,
  type AuthenticatedUser,
} from '@nairacloud/common';
import { BillingService } from './billing.service';
import { WalletService } from './wallet.service';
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

class FundWalletDto {
  @IsInt()
  @Min(MIN_WALLET_FUND_NGN)
  amount!: number;
}

class VerifyWalletDto {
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
    private readonly walletService: WalletService,
    private readonly subscriptions: SubscriptionsService,
    private readonly invoices: InvoicesService,
    @InjectQueue(QUEUES.BILLING) private readonly billingQueue: Queue,
  ) {}

  @Get('wallet')
  @ApiCookieAuth('access-cookie')
  @ApiOperation({ summary: 'Get wallet balance and recent transactions' })
  getWallet(@CurrentUser() user: AuthenticatedUser) {
    return this.walletService.getWallet(user.id);
  }

  @Post('wallet/fund')
  @ApiCookieAuth('access-cookie')
  @ApiOperation({ summary: 'Initialize Paystack transaction to fund the wallet' })
  fundWallet(@CurrentUser() user: AuthenticatedUser, @Body() dto: FundWalletDto) {
    return this.walletService.fundWallet(user.id, dto.amount);
  }

  @Post('wallet/verify')
  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @ApiOperation({ summary: 'Manually verify a wallet funding transaction' })
  verifyWallet(@CurrentUser() user: AuthenticatedUser, @Body() dto: VerifyWalletDto) {
    return this.walletService.verifyFunding(user.id, dto.reference);
  }

  @Post('checkout')
  @ApiCookieAuth('access-cookie')
  @ApiOperation({
    summary:
      'Create a Paystack transaction. Frontend must not treat the redirect as payment success.',
  })
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutDto) {
    return this.billing.checkout(user.id, dto.instanceId);
  }

  /**
   * Verify a checkout payment immediately (instead of waiting for the Paystack
   * webhook). Enqueues a verify-payment job so verification is retried
   * reliably in the background; on success the job enqueues provisioning.
   */
  @Post('checkout/verify')
  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @ApiOperation({
    summary:
      'Immediately verify a Paystack checkout reference and provision on success.',
  })
  async verifyCheckout(@Body() dto: VerifyCheckoutDto) {
    if (!dto.reference) {
      throw new AppError('VALIDATION', 'reference is required', 400);
    }
    await this.billingQueue.add(
      JOBS.VERIFY_PAYMENT,
      { reference: dto.reference },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        // BullMQ rejects custom job IDs containing ':' (reserved for repeatable jobs).
        jobId: `verify-${dto.reference}`,
      },
    );
    return { queued: true, reference: dto.reference };
  }

  @Public()
  @SkipCsrf()
  @Post('webhooks/paystack')
  @ApiExcludeEndpoint()
  @ApiOperation({ summary: 'Paystack webhook. Signature verified, processed asynchronously.' })
  webhooks(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-paystack-signature') signature?: string,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.billing.enqueueWebhook(raw, signature);
  }

  /**
   * Manual retry: user clicks "Payment verified" on the dashboard and we
   * re-verify the Paystack reference. This is a safety net for the case where
   * the Paystack webhook was delayed/lost and the instance is stuck in CREATING.
   */
  @Public()
  @SkipCsrf()
  @Post('paystack/retry')
  @ApiOperation({
    summary:
      'Re-verify a Paystack payment reference. Triggers provisioning if the payment is confirmed.',
  })
  async retryPayment(@Body('reference') reference: string) {
    if (!reference) {
      throw new AppError('VALIDATION', 'reference is required', 400);
    }
    return this.billing.retryVerification(reference);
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
