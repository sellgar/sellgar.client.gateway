import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AxiosResponse } from 'axios';

@Injectable()
export class FilesService {
  constructor(
    private readonly config: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  getByPath(path: string): Promise<AxiosResponse> {
    return this.httpService.axiosRef.get(
      this.config.getOrThrow<string>('API_FILE_SRV') + '/files/' + path.split('/').map(encodeURIComponent).join('/'),
      { responseType: 'stream' },
    );
  }

  getImageByUuid(uuid: string, query: Record<string, unknown>): Promise<AxiosResponse> {
    return this.httpService.axiosRef.get(this.config.getOrThrow<string>('API_FILE_SRV') + '/images/' + uuid, {
      responseType: 'stream',
      params: query,
    });
  }
}
