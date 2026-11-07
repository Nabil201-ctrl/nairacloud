import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class LegalAcceptanceDto {
  @ApiProperty({ enum: ['terms', 'privacy', 'cookies', 'acceptable-use', 'dpa'] })
  @IsString()
  documentType!: string;

  @ApiProperty({ example: '1.0.0' })
  @IsString()
  version!: string;
}

export class SignupDto {
  @ApiProperty({ example: 'ada@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8, example: 'Str0ngPass!' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).+$/, {
    message: 'password must contain at least one letter, one number and one symbol',
  })
  password!: string;

  @ApiPropertyOptional({ example: 'Ada Lovelace' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: 'nabil201', description: 'Referral code (if invited)' })
  @IsOptional()
  @IsString()
  referralCode?: string;

  @ApiProperty({
    type: [LegalAcceptanceDto],
    description: 'Required: terms and privacy acceptances',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LegalAcceptanceDto)
  legalAcceptances!: LegalAcceptanceDto[];
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  password!: string;
}

/**
 * Accepts either the emailed link token (`{ token }`) or the 6-digit code
 * (`{ email, otp }`). Older deployments send codes; current ones send links.
 */
export class VerifyEmailDto {
  @ApiPropertyOptional({ example: 'verification_token_hex' })
  @ValidateIf((o: VerifyEmailDto) => !o.email && !o.otp)
  @IsString()
  @MinLength(1)
  token?: string;

  @ApiPropertyOptional({ example: 'ada@example.com' })
  @ValidateIf((o: VerifyEmailDto) => !o.token)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '123456' })
  @ValidateIf((o: VerifyEmailDto) => !o.token)
  @IsString()
  @MinLength(6)
  @MaxLength(6)
  otp?: string;
}

export class ResendVerificationDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  token!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).+$/, {
    message: 'password must contain at least one letter, one number and one symbol',
  })
  password!: string;
}

export class MfaChallengeDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(6)
  @MaxLength(6)
  token!: string;
}
