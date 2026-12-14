import { Body, Controller, Header, Post, Req, UseGuards } from '@nestjs/common';

import { SessionGuard } from '../../../identity_srv/v1/session.guard';
import { SessionRequest } from '../../../identity_srv/v1/session.types';
import { OrderService } from '../application/order.service';
import { CancelLinkedOrderDto } from './dto/cancel-linked-order.dto';
import { OrderLinkDto } from './dto/order-link.dto';
import { PayLinkedOrderDto } from './dto/pay-linked-order.dto';

@Controller('v1/order-links')
@UseGuards(SessionGuard)
export class OrderLinkController {
  constructor(private readonly orders: OrderService) {}

  @Header('Cache-Control', 'no-store')
  @Post('resolve')
  resolve(
    @Req()
    req: SessionRequest,
    @Body()
    input: OrderLinkDto,
  ) {
    return this.orders.linked(req.principal!, input);
  }

  @Header('Cache-Control', 'no-store')
  @Post('cancel')
  cancel(@Req() req: SessionRequest, @Body() input: CancelLinkedOrderDto) {
    return this.orders.cancelLinked(req.principal!, input);
  }

  @Header('Cache-Control', 'no-store')
  @Post('pay')
  pay(
    @Req()
    req: SessionRequest,
    @Body()
    input: PayLinkedOrderDto,
  ) {
    return this.orders.payLinked(req.principal!, input);
  }
}
