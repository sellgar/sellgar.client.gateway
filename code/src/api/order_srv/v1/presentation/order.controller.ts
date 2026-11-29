import { Body, Controller, Header, Get, Param, Post, Req, UseGuards } from '@nestjs/common';

import { SessionGuard } from '../../../identity_srv/v1/session.guard';
import { SessionRequest } from '../../../identity_srv/v1/session.types';
import { OrderService } from '../application/order.service';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { ConfirmOrderDto } from './dto/confirm-order.dto';
import { CreateDraftDto } from './dto/create-draft.dto';
import { OrderCommandDto } from './dto/order-command.dto';
import { OrderReferenceDto } from './dto/order-reference.dto';

@Controller('v1/orders')
@UseGuards(SessionGuard)
export class OrderController {
  constructor(private readonly orders: OrderService) {}

  @Header('Cache-Control', 'no-store')
  @Post('drafts')
  draft(
    @Req()
    req: SessionRequest,
    @Body()
    input: CreateDraftDto,
  ) {
    return this.orders.draft(req.principal!, input);
  }

  @Header('Cache-Control', 'no-store')
  @Get(':externalUuid')
  get(
    @Req()
    req: SessionRequest,
    @Param()
    params: OrderReferenceDto,
  ) {
    return this.orders.get(req.principal!, params.externalUuid);
  }

  @Header('Cache-Control', 'no-store')
  @Post(':externalUuid/confirm')
  confirm(
    @Req()
    req: SessionRequest,
    @Param()
    params: OrderReferenceDto,
    @Body()
    input: ConfirmOrderDto,
  ) {
    return this.orders.confirm(req.principal!, params.externalUuid, input);
  }

  @Header('Cache-Control', 'no-store')
  @Post(':externalUuid/cancel')
  cancel(@Req() req: SessionRequest, @Param() params: OrderReferenceDto, @Body() input: CancelOrderDto) {
    return this.orders.cancel(req.principal!, params.externalUuid, input);
  }

  @Header('Cache-Control', 'no-store')
  @Post(':externalUuid/pay')
  pay(
    @Req()
    req: SessionRequest,
    @Param()
    params: OrderReferenceDto,
    @Body()
    input: OrderCommandDto,
  ) {
    return this.orders.pay(req.principal!, params.externalUuid, input);
  }
}
