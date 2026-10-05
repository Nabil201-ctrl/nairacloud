import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '@nairacloud/common';
import { ApiKeyService } from '../api-keys/api-keys.service';
import { PARTNER_TOKEN_PREFIX, PartnerAuthService } from './partner-auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Injectable()
export class CombinedAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtGuard: JwtAuthGuard,
    private readonly apiKeys: ApiKeyService,
    private readonly partnerAuth: PartnerAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const path = (req.path ?? '').split('?')[0];
    if (path === '/metrics' || path === '/health' || path === '/ready') {
      return true;
    }

    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token.startsWith('nc_live_') || token.startsWith('nc_test_')) {
      req.user = await this.apiKeys.authenticate(token);
      return true;
    }
    if (token.startsWith(PARTNER_TOKEN_PREFIX)) {
      req.user = await this.partnerAuth.authenticate(token);
      return true;
    }
    const result = await this.jwtGuard.canActivate(context);
    return result as boolean;
  }
}
