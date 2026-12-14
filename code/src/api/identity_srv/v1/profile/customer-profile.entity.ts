import { Expose } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID } from 'class-validator';

export class CustomerProfileEntity {
  @Expose()
  @IsUUID()
  uuid: string;

  @Expose()
  @IsOptional()
  @IsString()
  name: string | null;

  @Expose()
  @IsOptional()
  @IsString()
  surname: string | null;

  @Expose()
  @IsOptional()
  @IsString()
  patronymic: string | null;

  @Expose()
  @IsOptional()
  @IsISO8601()
  birthday: string | null;

  @Expose()
  @IsOptional()
  @IsIn(['MALE', 'FEMALE'])
  sex: 'MALE' | 'FEMALE' | null;
}
