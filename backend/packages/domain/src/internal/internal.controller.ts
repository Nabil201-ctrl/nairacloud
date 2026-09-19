import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import { Public, SkipCsrf } from '@nairacloud/common';
import { AgentJobStatus, PrismaService } from '@nairacloud/prisma';
import { NodesService } from '../nodes/nodes.service';
import { UsageService } from '../usage/usage.service';
import { AgentHmacGuard } from './agent-hmac.guard';

class RegisterDto {
  @IsString() name!: string;
  @IsString() provider!: string;
  @IsString() region!: string;
  @IsOptional() @IsString() hostname?: string;
  @IsOptional() @IsString() agentVersion?: string;
  @IsNumber() totalCpu!: number;
  @IsNumber() totalRamMb!: number;
  @IsNumber() totalStorageGb!: number;
  @IsNumber() reservedCpu!: number;
  @IsNumber() reservedRamMb!: number;
  @IsNumber() reservedStorageGb!: number;
  @IsOptional() @IsNumber() usedCpu?: number;
  @IsOptional() @IsNumber() usedRamMb?: number;
  @IsOptional() @IsNumber() usedStorageGb?: number;
  @IsOptional() @IsNumber() instanceCount?: number;
}

class HeartbeatDto {
  @IsOptional() @IsNumber() cpuPct?: number;
  @IsOptional() @IsNumber() ramUsedMb?: number;
  @IsOptional() @IsNumber() diskUsedGb?: number;
  @IsOptional() @IsNumber() networkMbps?: number;
  @IsOptional() @IsNumber() instanceCount?: number;
  @IsOptional() @IsNumber() usedCpu?: number;
  @IsOptional() @IsNumber() usedRamMb?: number;
  @IsOptional() @IsNumber() usedStorageGb?: number;
}

class MetricsPushDto {
  @IsString() instanceId!: string;
  @IsNumber() cpuPct!: number;
  @IsNumber() ramMb!: number;
  @IsNumber() diskGb!: number;
  @IsNumber() networkMb!: number;
}

@ApiExcludeController()
@Public()
@SkipCsrf()
@UseGuards(AgentHmacGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly nodes: NodesService,
    private readonly usage: UsageService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('nodes/register')
  register(@Body() dto: RegisterDto) {
    return this.nodes.register(dto);
  }

  @Post('nodes/:id/heartbeat')
  heartbeat(@Param('id') id: string, @Body() dto: HeartbeatDto) {
    return this.nodes.heartbeat(id, dto);
  }

  @Post('nodes/:id/metrics')
  async metrics(@Body() dto: MetricsPushDto) {
    await this.usage.ingest(dto.instanceId, dto);
    return { ok: true };
  }

  @Post('jobs/:jobId/ack')
  async ack(@Param('jobId') jobId: string) {
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { status: AgentJobStatus.ACKED, ackedAt: new Date() },
    });
    return { ok: true };
  }

  @Post('jobs/:jobId/complete')
  async complete(@Param('jobId') jobId: string, @Body() body: Record<string, unknown>) {
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: {
        status: AgentJobStatus.COMPLETED,
        completedAt: new Date(),
        payload: body as object,
      },
    });
    return { ok: true };
  }

  @Post('jobs/:jobId/fail')
  async fail(@Param('jobId') jobId: string, @Body() body: { error?: string }) {
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { status: AgentJobStatus.FAILED, error: body.error },
    });
    return { ok: true };
  }
}
