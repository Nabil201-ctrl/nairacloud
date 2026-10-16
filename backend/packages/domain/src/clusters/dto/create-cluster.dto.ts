import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID } from 'class-validator';

export class CreateClusterDto {
  @ApiProperty({ example: 'chatwoot' })
  @IsString()
  appId!: string;

  @ApiProperty({ example: 'plan_pro' })
  @IsString()
  planId!: string;
}
