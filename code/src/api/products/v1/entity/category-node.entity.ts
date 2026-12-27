import { Expose, Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';

export class CategoryNodeEntity {
  @Expose()
  @IsUUID()
  uuid: string;

  @Expose()
  @IsString()
  @MaxLength(256)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  code: string;

  @Expose()
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  name: string;

  @Expose()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CategoryNodeEntity)
  children: CategoryNodeEntity[];
}
