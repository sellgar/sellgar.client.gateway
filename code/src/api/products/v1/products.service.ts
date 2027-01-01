import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { StoreProductGateway } from './gateway/store-product.gateway';
import { StoreQueryInput } from './gateway/input/store-query.input';
import { ProductsQueryInput } from './service/input/products-query.input';
import { StoreOfferEntity, PublicOfferCard, PublicOfferDetail, PublicProductResult } from './product.types';

@Injectable()
export class ProductsService {
  constructor(
    private readonly storeProductGateway: StoreProductGateway,
    private readonly config: ConfigService,
  ) {}

  async findAll(query: ProductsQueryInput): Promise<PublicProductResult> {
    const offers = await this.storeProductGateway.findOffersAll(this.createStoreQuery(query));
    const items = offers.items.map((offer) => this.compose(offer));
    return { items, meta: offers.meta };
  }

  async findOfferByUuid(uuid: string): Promise<PublicOfferDetail> {
    const detail = await this.storeProductGateway.findOfferByUuid(uuid);
    if (detail.offer.shopUuid !== this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID'))
      throw new NotFoundException('Store offer not found');
    const offer = this.compose(detail.offer);
    const siblingOffers = detail.siblingOffers.map((item) => this.compose(item));
    return { offer, siblingOffers, categories: detail.categories };
  }

  private createStoreQuery({
    search,
    categoryUuid,
    brandCode,
    limit,
    nextToken,
    offset,
  }: ProductsQueryInput): StoreQueryInput {
    return {
      search,
      categoryUuid,
      brandCode,
      limit,
      nextToken,
      offset,
      shopUuid: this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID'),
    };
  }

  private compose(offer: StoreOfferEntity): PublicOfferCard {
    const product = offer.productSnapshot;
    const variant = offer.variantSnapshot;
    if (!product || product.productUuid !== offer.productUuid)
      throw new BadGatewayException('Store offer is missing its product display data');
    if (!variant || variant.variantUuid !== offer.variantUuid || variant.productUuid !== offer.productUuid)
      throw new BadGatewayException('Store offer is missing its variant display data');
    return {
      uuid: offer.uuid,
      offerUuid: offer.uuid,
      storeProductUuid: offer.storeProductUuid,
      productUuid: product.productUuid,
      variantUuid: variant.variantUuid,
      name: variant.name || product.name,
      description: variant.description || product.description,
      product: {
        uuid: product.productUuid,
        name: product.name,
        description: product.description,
        properties: product.properties,
      },
      brand: product.brand,
      variant: {
        uuid: variant.variantUuid,
        name: variant.name,
        description: variant.description,
        properties: variant.properties,
        images: variant.images.map((image) => ({
          imageUuid: image.imageUuid,
          fileName: image.fileName,
          source: image.source,
          path: image.path,
          order: image.sortOrder,
          imageUrl: image.source === 'external' ? image.path : undefined,
        })),
      },
      records: offer.records,
      priceRange: offer.priceRange ?? null,
      createdAt: offer.createdAt,
      updatedAt: offer.updatedAt,
    };
  }
}
