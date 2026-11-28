import { Transform } from 'class-transformer';
import { IsEmail, IsPhoneNumber, MaxLength } from 'class-validator';
import { OrderCommandDto } from './order-command.dto';
export class ConfirmOrderDto extends OrderCommandDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s()-]/g, '') : value))
  @IsPhoneNumber()
  @MaxLength(16)
  phone: string;
}
