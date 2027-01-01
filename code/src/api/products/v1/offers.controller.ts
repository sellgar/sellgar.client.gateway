import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';

import { ProductsService } from './products.service';

@Controller('v1/offers')
export class OffersController {
  constructor(private readonly productsService: ProductsService) {}

  @Get(':uuid')
  findByUuid(@Param('uuid', new ParseUUIDPipe()) uuid: string) {
    return this.productsService.findOfferByUuid(uuid);
  }
}
