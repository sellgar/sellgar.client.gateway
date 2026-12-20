import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ApiIdentityV1Module } from '../../identity_srv/v1/api.module';
import { ReceivingService } from './application/receiving.service';
import { FulfillmentServiceClient } from './data/fulfillment-service.client';
import { FULFILLMENT_COMMAND_SERVICE } from './data/fulfillment-service.constants';
import { ReceivingController } from './presentation/receiving.controller';

@Module({
  imports: [
    ApiIdentityV1Module,
    ClientsModule.registerAsync([
      {
        name: FULFILLMENT_COMMAND_SERVICE,
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.RMQ,
          options: {
            urls: [
              {
                hostname: config.getOrThrow('AMQP_HOSTNAME'),
                port: config.getOrThrow('AMQP_PORT'),
                username: config.getOrThrow('AMQP_USERNAME'),
                password: config.getOrThrow('AMQP_PASSWORD'),
              },
            ],
            queue: config.getOrThrow<string>('AMQP_FULFILLMENT_SRV_COMMAND_QUEUE'),
            queueOptions: { durable: true },
          },
        }),
      },
    ]),
  ],
  controllers: [ReceivingController],
  providers: [ReceivingService, FulfillmentServiceClient],
})
export class ApiFulfillmentV1Module {}
