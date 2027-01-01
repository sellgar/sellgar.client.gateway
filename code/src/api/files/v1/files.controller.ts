import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { Response } from 'express';

import { FilesService } from './files.service';

@Controller('v1/files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Get('content/*path')
  async getByPath(@Param('path') path: string | string[], @Res() res: Response) {
    const stream = await this.filesService.getByPath(Array.isArray(path) ? path.join('/') : path);
    res.header('Content-Type', String(stream.headers['content-type'] ?? 'application/octet-stream'));
    stream.data.pipe(res);
  }

  @Get(':uuid')
  async getImageByUuid(@Param('uuid') uuid: string, @Query() query: Record<string, unknown>, @Res() res: Response) {
    const stream = await this.filesService.getImageByUuid(uuid, query);
    const contentType = stream.headers['content-type'];

    res.header('Accept', 'image/webp');
    res.header('Content-Type', typeof contentType === 'string' ? contentType : 'binary/octet-stream');

    stream.data.pipe(res);
  }
}
