import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { plainToInstance } from 'class-transformer';
import { validateOrReject } from 'class-validator';
import { StoreQueryDto } from './dto/store-query.dto';
import { StoreQueryInput } from './input/store-query.input';

import { StoreOfferDetailEntity, StoreOfferResult } from '../product.types';

@Injectable()
export class StoreProductGateway {
  constructor(@Inject('STORE_COMMAND_SERVICE') private readonly storeProxy: ClientProxy) {}

  async findOffersAll(input: StoreQueryInput = {}): Promise<StoreOfferResult> {
    const query = await this.createQuery(input);
    return firstValueFrom(this.storeProxy.send({ cmd: 'store.offer.getAll' }, { query }));
  }

  async findOfferByUuid(uuid: string): Promise<StoreOfferDetailEntity> {
    return firstValueFrom(this.storeProxy.send({ cmd: 'store.offer.getByUuid' }, { uuid }));
  }
  private async createQuery(input: StoreQueryInput): Promise<StoreQueryDto> {
    const query = plainToInstance(StoreQueryDto, input, { excludeExtraneousValues: true });
    await validateOrReject(query);
    return query;
  }
}
