import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AppError,
  CurrentUser,
  Public,
  SkipCsrf,
  type AuthenticatedUser,
} from '@nairacloud/common';
import { AuthService } from './auth.service';
import { TurnstileService } from './turnstile.service';
import { clearAuthCookies, setAuthCookies } from './cookies';
import {
  ForgotPasswordDto,
  LoginDto,
  MfaChallengeDto,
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
    private readonly turnstile: TurnstileService,
  ) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('signup')
  @ApiOperation({ summary: 'Create an account and send a 6-digit email OTP' })
  async signup(@Body() dto: SignupDto, @Req() req: Request) {
    const ok = await this.turnstile.verify(dto.turnstileToken, clientIp(req));
    if (!ok) {
      throw new AppError('TURNSTILE_FAILED', 'Bot verification failed. Please try again.', 400);
    }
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
    return { message: result.message, user: result.user, mfaRequired: result.mfaRequired };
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
    const ok = await this.turnstile.verify(dto.turnstileToken, clientIp(req));
    if (!ok) {
      throw new AppError('TURNSTILE_FAILED', 'Bot verification failed. Please try again.', 400);
    }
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
    return {
      user: result.user,
      mfaRequired: result.mfaRequired,
      onboardingComplete: result.onboardingComplete === true,
    };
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

  // ── MFA (TOTP) ───────────────────────────────────────────────────────────

  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('mfa/setup')
  @ApiOperation({
    summary:
      'Generate a TOTP secret for MFA enrollment. Returns an otpauth:// URI + secret to scan with an authenticator app. Does NOT enable 2FA until /mfa/verify-code is called.',
  })
  mfaSetup(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.mfaSetup(user.id);
  }

  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('mfa/verify-code')
  @ApiOperation({
    summary:
      'Confirm the TOTP code from your authenticator app to enable two-factor authentication on your account.',
  })
  mfaEnable(@CurrentUser() user: AuthenticatedUser, @Body() dto: MfaChallengeDto) {
    return this.auth.mfaEnable(user.id, dto.token);
  }

  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('mfa/challenge')
  @ApiOperation({
    summary:
      'Complete the post-login MFA challenge with a TOTP code. On success swaps the session for an MFA-verified access token (required for admin endpoints).',
  })
  async mfaChallenge(
    @Body() dto: MfaChallengeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // The just-issued (pre-MFA) access token is required to bind the challenge.
    const user = req.user as AuthenticatedUser | undefined;
    if (!user || user.authMethod !== 'jwt') {
      throw new AppError('UNAUTHORIZED', 'MFA challenge requires a login session', 401);
    }
    const tokens = await this.auth.verifyMfaChallenge(
      user.id,
      dto.token,
      clientIp(req),
      req.headers['user-agent'],
    );
    setAuthCookies(res, this.config, tokens);
    return { mfaVerified: true };
  }

  @ApiCookieAuth('access-cookie')
  @SkipCsrf()
  @Post('mfa/disable')
  @ApiOperation({
    summary: 'Disable two-factor authentication (requires a valid current TOTP code).',
  })
  mfaDisable(@CurrentUser() user: AuthenticatedUser, @Body() dto: MfaChallengeDto) {
    return this.auth.mfaDisable(user.id, dto.token);
  }

  @Public()
  @SkipCsrf()
  @Get('me')
  @ApiOperation({
    summary:
      'Current session identity. Accepts a live access token, or a valid unrevoked refresh token so the server-rendered dashboard gates can still identify a session after the short-lived access token expires.',
  })
  async me(@Req() req: Request) {
    const userId = await this.auth.resolveSessionUserId(req.cookies ?? {});
    return this.auth.me(userId);
  }
}

export function clientIp(req: Request): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string') return xf.split(',')[0].trim();
  return req.ip ?? req.socket.remoteAddress ?? '0.0.0.0';
}
