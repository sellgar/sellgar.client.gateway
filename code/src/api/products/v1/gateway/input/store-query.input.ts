import { CursorQueryDto } from '@sellgar/pagination';

export interface StoreQueryInput extends Partial<CursorQueryDto> {
  search?: string;
  shopUuid?: string;
  productUuid?: string;
  categoryUuid?: string | string[];
  brandCode?: string | string[];
}
