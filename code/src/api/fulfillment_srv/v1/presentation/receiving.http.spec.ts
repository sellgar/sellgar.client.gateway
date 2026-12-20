import { randomUUID } from 'node:crypto';

import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import request from 'supertest';

import { AllExceptionsFilter } from '@/common/exceptions/all-exception.filter';
import { IDENTITY_COMMAND_SERVICE } from '../../../identity_srv/v1/identity.gateway';
import { ApiFulfillmentV1Module } from '../api.module';
import { FULFILLMENT_COMMAND_SERVICE } from '../data/fulfillment-service.constants';

describe('Storefront receiving options boundary', () => {
  let app: INestApplication;
  const send = jest.fn(),
    identity = jest.fn();
  const shopUuid = randomUUID(),
    ownerUuid = randomUUID(),
    sessionUuid = randomUUID();
  const version = '9007199254740993';
  const method = {
    methodCode: 'pickup',
    name: 'Получение',
    version,
    methodVersion: version,
    costType: 'free',
    uuid: randomUUID(),
  };
  const point = {
    uuid: randomUUID(),
    name: 'ПВЗ',
    address: 'Адрес',
    instructions: null,
    version,
    settingVersion: version,
    settingUuid: randomUUID(),
  };
  const auth = (req: request.Test) =>
    req.set('Cookie', 'client.sid=test-session').set('x-device-id', 'device').set('User-Agent', 'Receiving test');

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              STOREFRONT_SHOP_UUID: shopUuid,
              AUTH_COOKIE: 'client.sid',
              AUTH_COOKIE_SECURE: false,
              SOCKET_TICKET_SECRET: 'secret-longer-than-thirty-two-characters',
              SOCKET_TICKET_AUDIENCE: 'realtime',
            }),
          ],
        }),
        ApiFulfillmentV1Module,
      ],
    })
      .overrideProvider(FULFILLMENT_COMMAND_SERVICE)
      .useValue({ send })
      .overrideProvider(IDENTITY_COMMAND_SERVICE)
      .useValue({ send: identity })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    identity.mockReturnValue(
      of({
        data: {
          status: 'active',
          userId: ownerUuid,
          ownerUuid,
          sessionId: sessionUuid,
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        },
      }),
    );
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => app.close());

  it('requires a customer session and only reads the configured storefront shop', async () => {
    for (const route of ['receiving-methods', 'pickup-points']) {
      await request(app.getHttpServer()).get(`/v1/fulfillment/${route}`).expect(401);
    }
    expect(send).not.toHaveBeenCalled();
    send.mockReturnValue(of({ items: [method], meta: { limit: 50, nextToken: 'next' } }));
    const result = await auth(request(app.getHttpServer()).get('/v1/fulfillment/receiving-methods'))
      .query({ shopUuid: randomUUID(), limit: 50, nextToken: 'cursor' })
      .expect(200);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'fulfillment.receivingOptions.get' },
      { shopUuid, limit: 50, nextToken: 'cursor' },
    );
    expect(result.body.items[0]).toEqual({ methodCode: method.methodCode, name: method.name });
    expect(result.body.meta.nextToken).toBe('next');
    expect(result.headers['cache-control']).toBe('no-store');
  });

  it('returns the point address while withholding internal shop-assignment identity', async () => {
    send.mockReturnValue(of({ items: [point], meta: { limit: 20, nextToken: null } }));
    const result = await auth(request(app.getHttpServer()).get('/v1/fulfillment/pickup-points')).expect(200);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'fulfillment.pickupPoint.available' },
      { shopUuid, limit: 50, nextToken: undefined },
    );
    expect(result.body.items[0].address).toBe(point.address);
    expect(result.body.items[0]).not.toHaveProperty('version');
    expect(result.body.items[0]).not.toHaveProperty('settingUuid');
  });

  it('preserves empty owner results and rejects invalid pagination or malformed nested responses', async () => {
    send.mockReturnValue(of({ items: [], meta: { limit: 20, nextToken: null } }));
    const empty = await auth(request(app.getHttpServer()).get('/v1/fulfillment/pickup-points')).expect(200);
    expect(empty.body.items).toEqual([]);
    send.mockClear();
    await auth(request(app.getHttpServer()).get('/v1/fulfillment/pickup-points')).query({ limit: 101 }).expect(400);
    expect(send).not.toHaveBeenCalled();
    send.mockReturnValue(of({ items: [{ ...point, address: 123 }], meta: { limit: 20, nextToken: null } }));
    await auth(request(app.getHttpServer()).get('/v1/fulfillment/pickup-points')).expect(502);
  });
});
