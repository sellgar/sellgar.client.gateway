import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
export class SetPasswordDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  requestId: string;
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  password: string;
}
