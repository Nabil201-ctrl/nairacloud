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
import { ApiCookieAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { Request } from 'express';
import {
  CurrentUser,
  PaginationQueryDto,
  Public,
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
  ) {}

  @Post('checkout')
  @ApiCookieAuth('access-cookie')
  @ApiOperation({
    summary: 'Create a Paystack transaction. Frontend must not treat the redirect as payment success.',
  })
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutDto) {
    return this.billing.checkout(user.id, dto.instanceId);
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
