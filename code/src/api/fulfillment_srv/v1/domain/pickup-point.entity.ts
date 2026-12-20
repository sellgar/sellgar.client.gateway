import { Expose } from 'class-transformer';
import { IsString, IsUUID, MinLength, ValidateIf } from 'class-validator';

export class PickupPointEntity {
  @Expose() @IsUUID() uuid: string;
  @Expose() @IsString() @MinLength(1) name: string;
  @Expose() @IsString() @MinLength(1) address: string;
  @Expose() @ValidateIf((_object, value) => value !== null) @IsString() instructions: string | null;
}
