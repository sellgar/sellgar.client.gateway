import { Expose } from 'class-transformer';
import { IsIn, IsString, IsUUID, ValidateIf } from 'class-validator';

export class CartImageEntity {
  @Expose() @IsIn(['s3', 'external']) source: 's3' | 'external';
  @Expose() @IsString() path: string;

  @Expose()
  @IsUUID()
  uuid: string;

  @Expose()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  fileName: string | null;
}
