import { VariantImageEntity } from './variant-image-entity';

export interface BrandEntity {
  code: string;
  name: string;
  description: string | null;
  images: VariantImageEntity[];
}
