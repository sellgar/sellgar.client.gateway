import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CategoryNodeEntity } from './entity/category-node.entity';
import { StoreCategoryGateway } from './gateway/store-category.gateway';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly categories: StoreCategoryGateway,
    private readonly config: ConfigService,
  ) {}

  async getTree(): Promise<{ nodes: CategoryNodeEntity[] }> {
    const shopUuid = this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID');
    const tree = await this.categories.getTree(shopUuid);

    return { nodes: tree.nodes };
  }
}
