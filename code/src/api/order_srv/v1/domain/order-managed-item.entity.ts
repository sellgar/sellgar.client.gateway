import { Expose } from 'class-transformer';
import { IsInt, IsString, IsUUID, Matches, Min } from 'class-validator';

export class OrderManagedItemEntity {
  @Expose() @IsUUID() recordUuid: string;
  @Expose() @IsInt() @Min(0) quantity: number;
  @Expose() @IsString() @Matches(/^\d+\.\d{2}$/) subtotal: string;
  @Expose() @IsInt() @Min(0) cancelledQuantity: number;
  @Expose() @IsInt() @Min(0) fulfilledQuantity: number;
  @Expose() @IsInt() @Min(0) returnedQuantity: number;
  @Expose() @IsInt() @Min(0) restockedQuantity: number;
}
