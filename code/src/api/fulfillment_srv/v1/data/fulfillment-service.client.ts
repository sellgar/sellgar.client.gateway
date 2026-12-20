import { BadGatewayException, GatewayTimeoutException, Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';

import { FULFILLMENT_COMMAND_SERVICE } from './fulfillment-service.constants';

@Injectable()
export class FulfillmentServiceClient {
  constructor(@Inject(FULFILLMENT_COMMAND_SERVICE) private readonly client: ClientProxy) {}

  async request<T extends object>(
    command: string,
    payload: object,
    ResultType: ClassConstructor<T>,
    timeoutMs = 5000,
  ): Promise<T> {
    let result: unknown;
    try {
      result = await firstValueFrom(this.client.send({ cmd: command }, payload).pipe(timeout(timeoutMs)));
    } catch (error) {
      if (error instanceof TimeoutError) throw new GatewayTimeoutException('Fulfillment service did not respond');
      throw error;
    }
    if (!result || typeof result !== 'object' || Array.isArray(result))
      throw new BadGatewayException('Invalid Fulfillment service response');
    const entity = plainToInstance(ResultType, result, { excludeExtraneousValues: true });
    if ((await validate(entity)).length) throw new BadGatewayException('Invalid Fulfillment service response');
    return entity;
  }
}
