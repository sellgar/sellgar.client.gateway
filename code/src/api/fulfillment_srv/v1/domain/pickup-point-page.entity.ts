import { Expose, Type } from 'class-transformer';
import { IsArray, IsDefined, ValidateNested } from 'class-validator';
import { CursorMetaEntity } from '@sellgar/pagination';

import { PickupPointEntity } from './pickup-point.entity';

export class PickupPointPageEntity {
  @Expose()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PickupPointEntity)
  items: PickupPointEntity[];

  @Expose()
  @IsDefined()
  @ValidateNested()
  @Type(() => CursorMetaEntity)
  meta: CursorMetaEntity;
}
