import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { CurrentUser, type AuthenticatedUser } from '@nairacloud/common';
import { UsageService } from './usage.service';

class HistoryQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  months = 6;
}

@ApiTags('Usage')
@ApiCookieAuth('access-cookie')
@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.usage.summary(user.id);
  }

  @Get('history')
  history(@CurrentUser() user: AuthenticatedUser, @Query() q: HistoryQuery) {
    return this.usage.history(user.id, q.months);
  }

  @Get('health')
  health(@CurrentUser() user: AuthenticatedUser) {
    return this.usage.health(user.id);
  }
}
