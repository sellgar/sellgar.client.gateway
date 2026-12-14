import { randomUUID } from 'node:crypto';

import { AllExceptionsFilter } from '@/common/exceptions/all-exception.filter';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import request from 'supertest';

import { IDENTITY_COMMAND_SERVICE } from '../../../identity_srv/v1/identity.gateway';
import { ApiOrderV1Module } from '../api.module';
import { ORDER_COMMAND_SERVICE } from '../data/order-service.constants';

describe('Customer checkout boundary', () => {
  let app: INestApplication;
  const send = jest.fn(),
    identity = jest.fn();
  const ownerUuid = randomUUID(),
    shopUuid = randomUUID(),
    sessionUuid = randomUUID();
  const orderUuid = randomUUID(),
    cartUuid = randomUUID(),
    recordUuid = randomUUID();
  const externalUuid = '7K3M-9R2D';
  const accessToken = 'a'.repeat(43);
  const snapshot = {
    ownerUuid,
    cartUuid,
    shop: { uuid: shopUuid, name: 'Магазин' },
    currencyCode: 'RUB',
    itemsTotal: '199.00',
    items: [
      {
        recordUuid,
        offerUuid: randomUUID(),
        productUuid: randomUUID(),
        variantUuid: randomUUID(),
        productName: 'Тарелка',
        variantName: 'Белая',
        article: null,
        clarifications: [],
        imageUuid: null,
        quantity: 1,
        expectedItemVersion: '2',
        unitPrice: { uuid: randomUUID(), value: '199.00', currencyCode: 'RUB' },
        subtotal: '199.00',
      },
    ],
  };
  const order = {
    uuid: orderUuid,
    externalUuid,
    version: '1',
    status: 'draft',
    snapshotVersion: 1,
    snapshot,
    email: null,
    phone: null,
    management: {
      items: [
        {
          recordUuid,
          quantity: 1,
          subtotal: '199.00',
          cancelledQuantity: 0,
          fulfilledQuantity: 0,
          returnedQuantity: 0,
          restockedQuantity: 0,
        },
      ],
      currentTotal: '199.00',
      paidAmount: '0.00',
      refundedAmount: '0.00',
      refundPendingAmount: '0.00',
      refundDueAmount: '0.00',
      inProcess: false,
    },
    paymentUuid: null,
    paymentProvider: null,
    paymentDueAt: null,
    failureCode: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const auth = (req: request.Test) =>
    req.set('Cookie', 'client.sid=test-session').set('x-device-id', 'device').set('User-Agent', 'Checkout test');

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
        ApiOrderV1Module,
      ],
    })
      .overrideProvider(ORDER_COMMAND_SERVICE)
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
    send.mockReturnValue(of(order));
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => app.close());

  it('requires session for owner operations; accepts only server-derived owner and shop', async () => {
    await request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`).expect(401);
    expect(send).not.toHaveBeenCalled();
    const commandId = randomUUID();
    const result = await auth(request(app.getHttpServer()).post('/v1/orders/drafts'))
      .send({
        commandId,
        cartUuid,
        ownerUuid: randomUUID(),
        shopUuid: randomUUID(),
        itemsTotal: '0.01',
        items: [{ recordUuid, quantity: 1, expectedItemVersion: '2', unitPrice: '0.01' }],
      })
      .expect(201);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'order.draft.create' },
      { commandId, cartUuid, ownerUuid, shopUuid, items: [{ recordUuid, quantity: 1, expectedItemVersion: '2' }] },
    );
    expect(result.body).not.toHaveProperty('uuid');
    expect(result.body.externalUuid).toBe(externalUuid);
    expect(result.body.snapshot.ownerUuid).toBeUndefined();
    expect(result.body.snapshot.cartUuid).toBeUndefined();
    expect(result.body.snapshot.items[0].expectedItemVersion).toBeUndefined();
    expect(result.headers['cache-control']).toBe('no-store');
  });

  it('never returns contacts from owner order read or payment responses', async () => {
    send.mockReturnValue(of({ ...order, phone: '+79991234567', email: 'private@example.org' }));
    const read = await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(200);
    const pay = await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/pay`))
      .send({ commandId: randomUUID(), expectedVersion: '1' })
      .expect(201);
    for (const response of [read, pay]) {
      expect(response.body).not.toHaveProperty('phone');
      expect(response.body).not.toHaveProperty('email');
      expect(response.body).not.toHaveProperty('uuid');
      expect(response.body.externalUuid).toBe(externalUuid);
    }
  });

  it('normalizes public codes and rejects internal UUIDs before calling Order', async () => {
    await auth(request(app.getHttpServer()).get('/v1/orders/7k3m9r2d')).expect(200);
    expect(send).toHaveBeenCalledWith({ cmd: 'order.getByExternalUuid' }, { externalUuid, ownerUuid, shopUuid });
    send.mockClear();
    for (const invalid of [orderUuid, 'IIII-OOOO', 'short']) {
      await auth(request(app.getHttpServer()).get(`/v1/orders/${invalid}`)).expect(400);
    }
    await auth(request(app.getHttpServer()).post('/v1/order-links/resolve'))
      .send({ externalUuid: orderUuid, accessToken })
      .expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects empty/duplicate selections and malformed email before Order', async () => {
    const base = { commandId: randomUUID(), cartUuid };
    await auth(request(app.getHttpServer()).post('/v1/orders/drafts'))
      .send({ ...base, items: [] })
      .expect(400);
    const item = { recordUuid, quantity: 1, expectedItemVersion: '2' };
    await auth(request(app.getHttpServer()).post('/v1/orders/drafts'))
      .send({ ...base, items: [item, item] })
      .expect(400);
    await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/confirm`))
      .send({ commandId: randomUUID(), email: 'invalid', phone: '+79991234567' })
      .expect(400);
    for (const phone of [undefined, '', '12345', 'not a phone'])
      await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/confirm`))
        .send({ commandId: randomUUID(), email: 'buyer@example.org', phone })
        .expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('returns the personal capability only in confirmation, and passes command UUID unchanged', async () => {
    const commandId = randomUUID();
    send.mockReturnValueOnce(of(order)).mockReturnValueOnce(
      of({
        order: {
          ...order,
          status: 'ready',
          paymentDueAt: '2026-12-01T12:00:00.000Z',
          email: 'buyer@example.org',
          phone: '+79991234567',
        },
        accessToken,
      }),
    );
    const result = await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/confirm`))
      .send({ commandId, email: 'buyer@example.org', phone: '+7 (999) 123-45-67' })
      .expect(201);
    expect(result.body.accessToken).toBe(accessToken);
    expect(result.body.order).not.toHaveProperty('phone');
    expect(result.body.order).not.toHaveProperty('email');
    expect(result.body.order).not.toHaveProperty('uuid');
    expect(result.body.order.externalUuid).toBe(externalUuid);
    expect(result.body.order.snapshot.ownerUuid).toBeUndefined();
    expect(send).toHaveBeenCalledWith(
      { cmd: 'order.confirm' },
      { ownerUuid, shopUuid, orderUuid, commandId, email: 'buyer@example.org', phone: '+79991234567' },
    );
  });

  it.each(['resolve', 'pay', 'cancel'])('requires a session for linked %s before contacting Order', async (action) => {
    await request(app.getHttpServer())
      .post(`/v1/order-links/${action}`)
      .send({ externalUuid, accessToken, commandId: randomUUID(), expectedVersion: '1' })
      .expect(401);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([401, 503])('does not resolve a link when Identity returns %s', async (statusCode) => {
    identity.mockReturnValue(throwError(() => ({ statusCode, message: 'Session unavailable' })));

    await auth(request(app.getHttpServer()).post('/v1/order-links/resolve'))
      .send({ externalUuid, accessToken })
      .expect(statusCode);
    expect(send).not.toHaveBeenCalled();
  });

  it.each(['resolve', 'pay', 'cancel'])(
    'rejects another customer for linked %s even with the valid token',
    async (action) => {
      send.mockReturnValue(of({ ...order, snapshot: { ...snapshot, ownerUuid: randomUUID() } }));

      await auth(request(app.getHttpServer()).post(`/v1/order-links/${action}`))
        .send({ externalUuid, accessToken, commandId: randomUUID(), expectedVersion: '1', ownerUuid })
        .expect(404);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith({ cmd: 'order.getByAccessToken' }, { accessToken });
    },
  );

  it('opens a personal link for its owner, but rejects a capability for a different order or shop', async () => {
    send.mockReturnValue(of({ ...order, phone: '+79991234567', email: 'private@example.org' }));
    const response = await auth(request(app.getHttpServer()).post('/v1/order-links/resolve'))
      .send({ externalUuid, accessToken })
      .expect(201);
    expect(response.body.snapshot.ownerUuid).toBeUndefined();
    expect(response.body).not.toHaveProperty('phone');
    expect(response.body).not.toHaveProperty('email');
    expect(response.body).not.toHaveProperty('uuid');
    expect(response.body.externalUuid).toBe(externalUuid);
    expect(identity).toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ cmd: 'order.getByAccessToken' }, { accessToken });
    await auth(request(app.getHttpServer()).post('/v1/order-links/resolve'))
      .send({ externalUuid: '0000-0000', accessToken })
      .expect(404);
    send.mockReturnValue(
      of({ ...order, snapshot: { ...snapshot, shop: { uuid: randomUUID(), name: 'Другой магазин' } } }),
    );
    await auth(request(app.getHttpServer()).post('/v1/order-links/resolve'))
      .send({ externalUuid, accessToken })
      .expect(404);
  });

  it('authorizes linked payment with the verified session, never from request owner identifiers', async () => {
    const commandId = randomUUID();
    send.mockImplementation(({ cmd }) =>
      of({
        ...order,
        status: cmd === 'order.getByAccessToken' ? 'ready' : 'processing',
        phone: '+79991234567',
        email: 'private@example.org',
      }),
    );
    const response = await auth(request(app.getHttpServer()).post('/v1/order-links/pay'))
      .send({ externalUuid, accessToken, commandId, expectedVersion: '1', ownerUuid: randomUUID() })
      .expect(201);
    expect(response.body).not.toHaveProperty('phone');
    expect(response.body).not.toHaveProperty('email');
    expect(response.body).not.toHaveProperty('uuid');
    expect(response.body.externalUuid).toBe(externalUuid);
    expect(send).toHaveBeenLastCalledWith(
      { cmd: 'order.pay' },
      { commandId, expectedVersion: '1', orderUuid, ownerUuid, shopUuid },
    );
  });

  it('requires the displayed invoice version for owner and linked payment', async () => {
    for (const expectedVersion of [undefined, '0', '-1', 2, 'bad']) {
      await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/pay`))
        .send({ commandId: randomUUID(), expectedVersion })
        .expect(400);
      await auth(request(app.getHttpServer()).post('/v1/order-links/pay'))
        .send({ externalUuid, accessToken, commandId: randomUUID(), expectedVersion })
        .expect(400);
    }
    expect(send).not.toHaveBeenCalled();
    const commandId = randomUUID();
    await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/pay`))
      .send({ commandId, expectedVersion: '7', amount: '0.01' })
      .expect(201);
    expect(send).toHaveBeenLastCalledWith(
      { cmd: 'order.pay' },
      { commandId, expectedVersion: '7', orderUuid, ownerUuid, shopUuid },
    );
  });

  it('cancels through the owner scope and never accepts a caller-selected actor', async () => {
    await request(app.getHttpServer())
      .post(`/v1/orders/${externalUuid}/cancel`)
      .send({ commandId: randomUUID(), expectedVersion: '1' })
      .expect(401);
    expect(send).not.toHaveBeenCalled();
    const commandId = randomUUID();
    const response = await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/cancel`))
      .send({ commandId, expectedVersion: '1', ownerUuid: randomUUID(), actorUuid: randomUUID(), reason: 'forged' })
      .expect(201);
    expect(send).toHaveBeenLastCalledWith(
      { cmd: 'order.cancel' },
      { commandId, expectedVersion: '1', orderUuid, ownerUuid, shopUuid },
    );
    expect(response.body).not.toHaveProperty('uuid');
    expect(response.body).not.toHaveProperty('phone');
    send.mockClear();
    await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/cancel`))
      .send({ commandId, expectedVersion: '-1' })
      .expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('allows personal-link cancellation only after verifying the session owner, link order and shop', async () => {
    const commandId = randomUUID();
    const input = { externalUuid, accessToken, commandId, expectedVersion: '1' };
    const response = await auth(request(app.getHttpServer()).post('/v1/order-links/cancel')).send(input).expect(201);
    expect(identity).toHaveBeenCalled();
    expect(send).toHaveBeenLastCalledWith(
      { cmd: 'order.cancel' },
      { commandId, expectedVersion: '1', orderUuid, ownerUuid, shopUuid },
    );
    expect(response.body).not.toHaveProperty('email');
    expect(response.body).not.toHaveProperty('uuid');
    send.mockClear();
    await auth(request(app.getHttpServer()).post('/v1/order-links/cancel'))
      .send({ ...input, externalUuid: '0000-0000' })
      .expect(404);
    expect(send.mock.calls.every(([pattern]) => pattern.cmd !== 'order.cancel')).toBe(true);
    send.mockClear();
    await auth(request(app.getHttpServer()).post('/v1/order-links/cancel'))
      .send({ ...input, accessToken: 'invalid' })
      .expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('preserves upstream failures and refuses malformed snapshots; no public test-result command', async () => {
    send.mockReturnValue(throwError(() => ({ statusCode: 409, message: 'Order not ready' })));
    await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/pay`))
      .send({ commandId: randomUUID(), expectedVersion: '1' })
      .expect(409);
    send.mockReturnValue(of({ ...order, snapshot: { ...snapshot, itemsTotal: 199 } }));
    await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(502);
    await request(app.getHttpServer()).post('/v1/payment/test/result').send({ outcome: 'succeeded' }).expect(404);
  });

  it.each(['partially_returned', 'returned'])(
    'exposes %s to the customer without waiting for refund',
    async (status) => {
      send.mockReturnValue(
        of({ ...order, status, management: { ...order.management, refundPendingAmount: '199.00' } }),
      );
      const response = await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(200);
      expect(response.body.status).toBe(status);
      expect(response.body.management.refundPendingAmount).toBe('199.00');
      expect(response.body.email).toBeUndefined();
      expect(response.body.phone).toBeUndefined();
    },
  );

  it('exposes current quantities and refund totals without administrative history', async () => {
    const management = {
      ...order.management,
      currentTotal: '0.00',
      paidAmount: '199.00',
      refundPendingAmount: '199.00',
    };
    send.mockReturnValue(
      of({
        ...order,
        status: 'cancelled',
        management,
        operations: [{ actorUuid: randomUUID(), reason: 'Private staff note' }],
      }),
    );
    const response = await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(200);
    expect(response.body.management).toEqual(management);
    expect(response.body.operations).toBeUndefined();
    expect(response.body.snapshot.ownerUuid).toBeUndefined();

    send.mockReturnValue(of({ ...order, management: { ...management, currentTotal: 0 } }));
    await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(502);
    send.mockReturnValue(
      of({ ...order, management: { ...management, items: [{ ...management.items[0], quantity: -1 }] } }),
    );
    await auth(request(app.getHttpServer()).get(`/v1/orders/${externalUuid}`)).expect(502);
    await auth(request(app.getHttpServer()).post(`/v1/orders/${externalUuid}/reduce`))
      .send({ commandId: randomUUID() })
      .expect(404);
  });
});
