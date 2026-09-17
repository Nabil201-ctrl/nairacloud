import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ALLOWED_IMAGES, ALL_IMAGES } from '@nairacloud/common';

export class CreateInstanceDto {
  @ApiProperty()
  @IsString()
  planId!: string;

  @ApiPropertyOptional({ enum: ['wallet', 'checkout'], default: 'wallet' })
  @IsOptional()
  @IsIn(['wallet', 'checkout'])
  payWith?: 'wallet' | 'checkout';

  @ApiPropertyOptional({ example: 'web-01' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/, {
    message: 'hostname must be lowercase alphanumeric and dashes',
  })
  hostname?: string;

  @ApiProperty({ enum: ALL_IMAGES, example: 'ubuntu-24.04' })
  @IsString()
  @IsIn([...ALL_IMAGES])
  image!: string;

  @ApiPropertyOptional({ enum: ['os', 'app'], default: 'os' })
  @IsOptional()
  @IsIn(['os', 'app'])
  imageType?: 'os' | 'app' = 'os';

  @ApiPropertyOptional({ example: 'Nigeria' })
  @IsOptional()
  @IsString()
  region?: string;

  @ApiProperty()
  @IsString()
  sshKeyId!: string;
}

export class RebuildInstanceDto {
  @ApiProperty({ enum: ALLOWED_IMAGES })
  @IsString()
  @IsIn([...ALLOWED_IMAGES])
  image!: string;
}

export class MetricsQueryDto {
  @ApiPropertyOptional({ enum: ['1h', '24h', '7d'], default: '1h' })
  @IsOptional()
  @IsIn(['1h', '24h', '7d'])
  range?: '1h' | '24h' | '7d' = '1h';
}
