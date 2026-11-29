import { IsString, Matches } from 'class-validator';
import { OrderReferenceDto } from './order-reference.dto';

export class OrderLinkDto extends OrderReferenceDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  accessToken: string;
}
