import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsDefined, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ProjectConfigDto {
  @ApiPropertyOptional({ example: 'npm run build' })
  @IsOptional()
  @IsString()
  buildCommand?: string | null;

  @ApiPropertyOptional({ example: 'npm start' })
  @IsOptional()
  @IsString()
  startCommand?: string | null;

  @ApiPropertyOptional({ example: 3000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number | null;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  rootDirectory?: string | null;
}

export class ProjectEnvVarDto {
  @ApiProperty({ example: 'DATABASE_URL' })
  @IsString()
  @IsNotEmpty()
  key!: string;

  @ApiPropertyOptional({ example: 'postgres://user:pw@host:5432/db' })
  @IsOptional()
  @IsString()
  value?: string | null;
}

export class CreateProjectDto {
  @ApiProperty({ example: 'storefront' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  /**
   * GitHub repository to connect (Vercel-style GitHub connect).
   * Example: acme/storefront or https://github.com/acme/storefront
   */
  @ApiProperty({ example: 'acme/storefront' })
  @IsString()
  @IsNotEmpty()
  repository!: string;

  @ApiProperty({ example: 'main' })
  @IsString()
  @IsNotEmpty()
  branch!: string;

  @ApiPropertyOptional({ example: 'nextjs' })
  @IsOptional()
  @IsString()
  runtime?: string | null;

  @ApiProperty({ type: ProjectConfigDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ProjectConfigDto)
  config!: ProjectConfigDto;

  @ApiProperty({ type: [ProjectEnvVarDto], example: [{ key: 'SECRET', value: 'value' }] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectEnvVarDto)
  env?: ProjectEnvVarDto[];

  @ApiProperty({ example: 'inst_123', description: 'Running instance owned by the account' })
  @IsString()
  @IsNotEmpty()
  targetInstanceId!: string;
}

export class UpdateProjectDto {
  @ApiPropertyOptional({ example: 'renamed-storefront' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'main' })
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional({ type: ProjectConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProjectConfigDto)
  config?: ProjectConfigDto;

  @ApiPropertyOptional({ type: [ProjectEnvVarDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectEnvVarDto)
  env?: ProjectEnvVarDto[];
}

export class ProjectDto {
  @ApiProperty({ example: 'proj_storefront' })
  id!: string;

  @ApiProperty({ example: 'storefront' })
  name!: string;

  @ApiProperty({ example: 'nextjs' })
  runtime!: string;

  @ApiProperty({ example: 'ACME' })
  state!: string;

  @ApiProperty({ example: 'storefront.nairacloud.app' })
  url!: string | null;

  @ApiProperty({ example: 'acme/storefront' })
  repository!: string;

  @ApiProperty({ example: 'main' })
  branch!: string;

  @ApiPropertyOptional({ example: 'inst_123' })
  targetInstanceId!: string | null;

  @ApiProperty({ example: '2026-10-20T04:11:53.680Z' })
  updatedAt!: string;

  @ApiProperty({ type: ProjectConfigDto })
  config!: ProjectConfigDto;

  @ApiProperty({ type: [ProjectEnvVarDto] })
  env!: ProjectEnvVarDto[];

  @ApiProperty({ example: 0 })
  envCount!: number;
}

export class DeployProjectDto {
  @ApiPropertyOptional({ example: 'inst_123' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  targetInstanceId?: string;
}
