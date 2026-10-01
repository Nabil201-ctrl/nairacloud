import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { CurrentUser, Public, SkipCsrf, type AuthenticatedUser } from '@nairacloud/common';
import { AuthService } from './auth.service';
import { clearAuthCookies, setAuthCookies } from './cookies';
import {
  ForgotPasswordDto,
  LoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { ConfigService } from '@nestjs/config';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('signup')
  @ApiOperation({ summary: 'Create an account and send a 6-digit email OTP' })
  signup(@Body() dto: SignupDto, @Req() req: Request) {
    return this.auth.signup(dto, clientIp(req), dto.legalAcceptances);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify-email')
  @ApiOperation({ summary: 'Verify email with the 6-digit OTP and start a session' })
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyEmail(
      dto.email,
      dto.otp,
      clientIp(req),
      req.headers['user-agent'],
    );
    setAuthCookies(res, this.config, {
      access: result.access,
      refresh: result.refresh,
      csrf: result.csrf,
    });
    return { message: result.message, user: result.user };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('resend-verification')
  @ApiOperation({ summary: 'Resend the email verification OTP' })
  resend(@Body() dto: ResendVerificationDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('login')
  @ApiOperation({
    summary: 'Log in. Sets nc_access, nc_refresh (httpOnly) and nc_csrf cookies.',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(
      dto.email,
      dto.password,
      clientIp(req),
      req.headers['user-agent'],
    );
    setAuthCookies(res, this.config, {
      access: result.access,
      refresh: result.refresh,
      csrf: result.csrf,
    });
    return { user: result.user };
  }

  @SkipCsrf()
  @Post('logout')
  @ApiCookieAuth('access-cookie')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshName = this.config.get<string>('COOKIE_REFRESH', 'nc_refresh');
    await this.auth.logout(req.cookies?.[refreshName]);
    clearAuthCookies(res, this.config);
    return { message: 'Logged out' };
  }

  @Public()
  @SkipCsrf()
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate access token using the refresh cookie' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshName = this.config.get<string>('COOKIE_REFRESH', 'nc_refresh');
    const tokens = await this.auth.refresh(
      req.cookies?.[refreshName],
      clientIp(req),
      req.headers['user-agent'],
    );
    setAuthCookies(res, this.config, tokens);
    return { message: 'Token refreshed' };
  }

  @Public()
  @SkipCsrf()
  @Post('forgot-password')
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Public()
  @SkipCsrf()
  @Post('reset-password')
  reset(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @ApiCookieAuth('access-cookie')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user.id);
  }
}

export function clientIp(req: Request): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string') return xf.split(',')[0].trim();
  return req.ip ?? req.socket.remoteAddress ?? '0.0.0.0';
}
