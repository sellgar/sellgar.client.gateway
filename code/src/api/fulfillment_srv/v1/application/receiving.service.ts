import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CursorQueryDto } from '@sellgar/pagination';

import { FulfillmentServiceClient } from '../data/fulfillment-service.client';
import { ReceivingMethodPageEntity } from '../domain/receiving-method-page.entity';
import { PickupPointPageEntity } from '../domain/pickup-point-page.entity';

@Injectable()
export class ReceivingService {
  constructor(
    private readonly config: ConfigService,
    private readonly client: FulfillmentServiceClient,
  ) {}

  methods(query: CursorQueryDto) {
    return this.client.request(
      'fulfillment.receivingOptions.get',
      {
        limit: query.limit,
        nextToken: query.nextToken,
        shopUuid: this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID'),
      },
      ReceivingMethodPageEntity,
    );
  }

  pickupPoints(query: CursorQueryDto) {
    return this.client.request(
      'fulfillment.pickupPoint.available',
      {
        limit: query.limit,
        nextToken: query.nextToken,
        shopUuid: this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID'),
      },
      PickupPointPageEntity,
    );
  }
}
