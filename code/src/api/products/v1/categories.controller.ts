import { Controller, Get, Header } from '@nestjs/common';

import { CategoriesService } from './categories.service';

@Controller('v1/categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  getTree() {
    return this.categories.getTree();
  }
}
