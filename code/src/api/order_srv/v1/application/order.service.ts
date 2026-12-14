import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validateOrReject } from 'class-validator';

import { ClientPrincipal } from '../../../identity_srv/v1/session.types';
import { OrderServiceClient } from '../data/order-service.client';
import { ScopedOrderEntity } from '../data/scoped-order.entity';
import { OrderConfirmationEntity } from '../domain/order-confirmation.entity';
import { OrderEntity } from '../domain/order.entity';
import { CancelLinkedOrderDto } from '../presentation/dto/cancel-linked-order.dto';
import { CancelOrderDto } from '../presentation/dto/cancel-order.dto';
import { ConfirmOrderDto } from '../presentation/dto/confirm-order.dto';
import { CreateDraftDto } from '../presentation/dto/create-draft.dto';
import { PayOrderDto } from '../presentation/dto/pay-order.dto';
import { OrderLinkDto } from '../presentation/dto/order-link.dto';
import { PayLinkedOrderDto } from '../presentation/dto/pay-linked-order.dto';

@Injectable()
export class OrderService {
  constructor(
    private readonly config: ConfigService,
    private readonly client: OrderServiceClient,
  ) {}

  draft(principal: ClientPrincipal, input: CreateDraftDto) {
    return this.client.request('order.draft.create', { ...input, ...this.scope(principal) }, OrderEntity);
  }

  get(principal: ClientPrincipal, externalUuid: string) {
    return this.client.request('order.getByExternalUuid', { externalUuid, ...this.scope(principal) }, OrderEntity);
  }

  async confirm(principal: ClientPrincipal, externalUuid: string, input: ConfirmOrderDto) {
    const order = await this.own(principal, externalUuid);
    return this.client.request(
      'order.confirm',
      { ...input, orderUuid: order.uuid, ...this.scope(principal) },
      OrderConfirmationEntity,
      30000,
    );
  }

  async pay(principal: ClientPrincipal, externalUuid: string, input: PayOrderDto) {
    const order = await this.own(principal, externalUuid);
    return this.client.request('order.pay', { ...input, orderUuid: order.uuid, ...this.scope(principal) }, OrderEntity);
  }

  async cancel(principal: ClientPrincipal, externalUuid: string, input: CancelOrderDto) {
    const order = await this.own(principal, externalUuid);
    return this.client.request(
      'order.cancel',
      { ...input, orderUuid: order.uuid, ...this.scope(principal) },
      OrderEntity,
    );
  }

  async cancelLinked(principal: ClientPrincipal, input: CancelLinkedOrderDto) {
    const order = await this.resolve(principal, input);
    return this.client.request(
      'order.cancel',
      {
        commandId: input.commandId,
        expectedVersion: input.expectedVersion,
        orderUuid: order.uuid,
        ...this.scope(principal),
      },
      OrderEntity,
    );
  }

  async linked(principal: ClientPrincipal, input: OrderLinkDto) {
    const order = plainToInstance(OrderEntity, await this.resolve(principal, input), { excludeExtraneousValues: true });
    await validateOrReject(order);
    return order;
  }

  async payLinked(principal: ClientPrincipal, input: PayLinkedOrderDto) {
    const order = await this.resolve(principal, input);
    return this.client.request(
      'order.pay',
      {
        commandId: input.commandId,
        expectedVersion: input.expectedVersion,
        orderUuid: order.uuid,
        ...this.scope(principal),
      },
      OrderEntity,
    );
  }

  private own(principal: ClientPrincipal, externalUuid: string) {
    return this.client.request(
      'order.getByExternalUuid',
      { externalUuid, ...this.scope(principal) },
      ScopedOrderEntity,
    );
  }

  private async resolve(principal: ClientPrincipal, input: OrderLinkDto) {
    const order = await this.client.request(
      'order.getByAccessToken',
      { accessToken: input.accessToken },
      ScopedOrderEntity,
    );
    if (
      order.externalUuid !== input.externalUuid ||
      order.snapshot.ownerUuid !== principal.ownerUuid ||
      order.snapshot.shop.uuid !== this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID')
    )
      throw new NotFoundException('Order not found');
    return order;
  }

  private scope(principal: ClientPrincipal) {
    return { ownerUuid: principal.ownerUuid, shopUuid: this.config.getOrThrow<string>('STOREFRONT_SHOP_UUID') };
  }
}
