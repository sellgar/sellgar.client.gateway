import { AccountingRecordEntity } from './accounting-record-entity';
import { PriceRangeEntity } from './price-range-entity';
import { ProductFieldEntity } from './product-field-entity';
import { BrandEntity } from './brand-entity';
import { VariantImageEntity } from './variant-image-entity';

export interface StoreOfferEntity {
  productSnapshot?: {
    productUuid: string;
    name: string;
    description: string | null;
    properties: ProductFieldEntity[];
    brand: BrandEntity | null;
  };
  variantSnapshot?: {
    variantUuid: string;
    productUuid: string;
    name: string;
    description: string | null;
    properties: ProductFieldEntity[];
    images: VariantImageEntity[];
  };
  uuid: string;
  storeProductUuid: string;
  shopUuid: string;
  productUuid: string;
  variantUuid: string;
  status: string;
  showing: boolean;
  records: AccountingRecordEntity[];
  priceRange: PriceRangeEntity | null;
  createdAt: string;
  updatedAt: string;
}
