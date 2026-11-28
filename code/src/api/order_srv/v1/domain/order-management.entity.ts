import { Expose, Type } from 'class-transformer';
import { IsArray, IsBoolean, IsString, Matches, ValidateNested } from 'class-validator';

import { OrderManagedItemEntity } from './order-managed-item.entity';

export class OrderManagementEntity {
  @Expose()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderManagedItemEntity)
  items: OrderManagedItemEntity[];
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) currentTotal: string;
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) paidAmount: string;
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) refundedAmount: string;
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) refundPendingAmount: string;
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) refundDueAmount: string;
  @Expose() @IsBoolean() inProcess: boolean;
}
