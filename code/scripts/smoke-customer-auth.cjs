// Exercises HTTP -> RabbitMQ -> Identity against the test-owned schema/queue.
const assert = require('node:assert/strict');
const { Test } = require('@nestjs/testing');
const { ConfigModule, ConfigService } = require('@nestjs/config');
const { ValidationPipe } = require('@nestjs/common');
const { ClientProxyFactory, Transport } = require('@nestjs/microservices');
const { ApiIdentityV1Module } = require('../dist/api/identity_srv/v1/api.module');
const { IDENTITY_COMMAND_SERVICE } = require('../dist/api/identity_srv/v1/identity.gateway');
const { AllExceptionsFilter } = require('../dist/common/exceptions/all-exception.filter');

module.exports = async function smokeCustomerAuth({ options, login, password, staffPassword, uuid, beforeRenew }) {
  const client = ClientProxyFactory.create({ transport: Transport.RMQ, options });
  const module = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), ApiIdentityV1Module],
  })
    .overrideProvider(IDENTITY_COMMAND_SERVICE)
    .useValue(client)
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        AUTH_COOKIE: 'customer-smoke.sid',
        AUTH_COOKIE_SECURE: false,
        SOCKET_TICKET_AUDIENCE: 'realtime',
        SOCKET_TICKET_SECRET: 'customer-smoke-signing-key-at-least-32-characters',
      }),
    )
    .compile();
  const app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  let cookie;
  try {
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const http = (path, { method = 'GET', body, overrideCookie, device = 'customer-smoke-device' } = {}) =>
      fetch(base + path, {
        method,
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Customer auth smoke',
          'x-device-id': device,
          ...((overrideCookie ?? cookie) ? { cookie: overrideCookie ?? cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    assert.equal((await http('/v1/auth/session')).status, 401);
    assert.equal(
      (await http('/v1/auth/login', { method: 'POST', body: { login, password: staffPassword } })).status,
      401,
    );
    const signIn = await http('/v1/auth/login', {
      method: 'POST',
      body: { login, password, gateway: 'admin_gw', ownerUuid: 'forged' },
    });
    assert.equal(signIn.status, 201);
    const issued = await signIn.json();
    assert.equal(issued.userUuid, uuid);
    assert.deepEqual(Object.keys(issued).sort(), ['expiresAt', 'sessionUuid', 'userUuid']);
    const setCookie = signIn.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    cookie = setCookie.split(';')[0];
    assert.equal((await http('/v1/auth/session')).status, 200);
    assert.equal((await http('/v1/auth/session', { device: 'another-device' })).status, 401);
    const failed = await http('/v1/auth/login', { method: 'POST', body: { login, password: 'wrong-password' } });
    assert.equal(failed.status, 401);
    assert.equal(failed.headers.get('set-cookie'), null);
    assert.equal((await http('/v1/auth/session')).status, 200);
    const firstCookie = cookie;
    const again = await http('/v1/auth/login', { method: 'POST', body: { login, password } });
    assert.equal(again.status, 201);
    cookie = again.headers.get('set-cookie').split(';')[0];
    assert.notEqual(cookie, firstCookie);
    assert.equal((await http('/v1/auth/session', { overrideCookie: firstCookie })).status, 401);
    await beforeRenew();
    const renewal = await http('/v1/auth/session', { method: 'POST' });
    assert.equal(renewal.status, 201);
    const previous = cookie;
    cookie = renewal.headers.get('set-cookie').split(';')[0];
    assert.notEqual(cookie, previous);
    assert.equal((await http('/v1/auth/session')).status, 200);
    assert.equal((await http('/v1/auth/logout', { method: 'POST' })).status, 201);
    assert.equal((await http('/v1/auth/session')).status, 401);
    return {
      staffPassword: 401,
      signIn: 201,
      session: 200,
      wrongDevice: 401,
      failedLoginPreservedSession: true,
      replacedSession: 401,
      renewal: 201,
      signOut: 201,
      revoked: 401,
    };
  } finally {
    await app.close();
    await client.close();
  }
};
