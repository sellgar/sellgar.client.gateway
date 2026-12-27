import { BadGatewayException, Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { plainToInstance } from 'class-transformer';
import { validateOrReject } from 'class-validator';
import { firstValueFrom } from 'rxjs';

import { StoreCategoryTreeDto } from './dto/store-category-tree.dto';

@Injectable()
export class StoreCategoryGateway {
  constructor(@Inject('STORE_COMMAND_SERVICE') private readonly storeProxy: ClientProxy) {}

  async getTree(shopUuid: string): Promise<StoreCategoryTreeDto> {
    const response = await firstValueFrom(this.storeProxy.send({ cmd: 'store.category.getTree' }, { shopUuid }));

    try {
      const tree = plainToInstance(StoreCategoryTreeDto, response, { excludeExtraneousValues: true });
      await validateOrReject(tree);

      if (tree.shopUuid !== shopUuid) {
        throw new BadGatewayException('Store returned categories from another shop');
      }

      return tree;
    } catch {
      throw new BadGatewayException('Store returned an invalid category tree');
    }
  }
}
