import { IsString, IsUUID, Matches } from 'class-validator';
import { OrderLinkDto } from './order-link.dto';
export class PayLinkedOrderDto extends OrderLinkDto {
  @IsUUID()
  commandId: string;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  expectedVersion: string;
}
