import { BadGatewayException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { IdentityGateway } from '../identity.gateway';
import { CustomerProfileEntity } from './customer-profile.entity';

@Injectable()
export class ProfileService {
  constructor(private readonly identity: IdentityGateway) {}

  async get(userUuid: string) {
    const result = await this.identity.request('identity.customer.profile.get', { accountUuid: userUuid });
    if (result === null) return { user: { uuid: userUuid }, person: null };

    const person = plainToInstance(CustomerProfileEntity, result, { excludeExtraneousValues: true });
    if (!person || (await validate(person)).length) {
      throw new BadGatewayException('Invalid Identity customer profile');
    }
    return { user: { uuid: userUuid }, person };
  }
}
