import { IsString, Matches } from 'class-validator';

import { OrderCommandDto } from './order-command.dto';

export class PayOrderDto extends OrderCommandDto {
  @IsString()
  @Matches(/^[1-9]\d*$/)
  expectedVersion: string;
}
