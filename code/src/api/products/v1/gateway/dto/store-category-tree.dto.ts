import { Expose, Type } from 'class-transformer';
import { IsArray, IsUUID, ValidateNested } from 'class-validator';

import { CategoryNodeEntity } from '../../entity/category-node.entity';

export class StoreCategoryTreeDto {
  @Expose()
  @IsUUID()
  shopUuid: string;

  @Expose()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CategoryNodeEntity)
  nodes: CategoryNodeEntity[];
}
