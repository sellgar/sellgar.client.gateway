import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { CursorQueryDto } from '@sellgar/pagination';

import { SessionGuard } from '../../../identity_srv/v1/session.guard';
import { ReceivingService } from '../application/receiving.service';

@Controller('v1/fulfillment')
@UseGuards(SessionGuard)
export class ReceivingController {
  constructor(private readonly receiving: ReceivingService) {}

  @Header('Cache-Control', 'no-store')
  @Get('receiving-methods')
  methods(@Query() query: CursorQueryDto) {
    return this.receiving.methods(query);
  }

  @Header('Cache-Control', 'no-store')
  @Get('pickup-points')
  pickupPoints(@Query() query: CursorQueryDto) {
    return this.receiving.pickupPoints(query);
  }
}
