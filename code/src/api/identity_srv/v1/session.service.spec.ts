import { randomUUID } from 'node:crypto';
import { SessionService } from './session.service';

const requestId = 'a'.repeat(43);
const context = { gateway: 'client_gw', device: 'browser', fingerprint: 'device', clientType: 'web' };
const issued = {
  uuid: randomUUID(),
  userId: randomUUID(),
  ownerUuid: randomUUID(),
  sessionSecret: 'fixture-secret',
  expiresAt: '2099-01-01T00:00:00Z',
};

describe('Customer authentication HTTP mapping', () => {
  const identity = { request: jest.fn() };
  const cookies = { read: jest.fn(), set: jest.fn() };
  let service: SessionService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new SessionService(identity as never, { build: () => context } as never, cookies as never);
  });

  it('only exposes the opaque challenge and server timing after requesting a code', async () => {
    identity.request.mockResolvedValue({
      requestId,
      expiresAt: issued.expiresAt,
      retryAt: issued.expiresAt,
      privateField: 'private',
    });
    expect(await service.requestCode({} as never, { login: 'buyer@example.org' })).toEqual({
      requestId,
      expiresAt: issued.expiresAt,
      retryAt: issued.expiresAt,
    });
    expect(identity.request).toHaveBeenCalledWith('identity.customer.auth.requestCode', {
      login: 'buyer@example.org',
      ...context,
    });
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('does not issue a session before the mandatory password setup', async () => {
    identity.request.mockResolvedValue({ step: 'set_password', requestId, expiresAt: issued.expiresAt });
    expect(await service.verifyCode({} as never, {} as never, { requestId, code: '123456' })).toEqual({
      step: 'set_password',
      requestId,
      expiresAt: issued.expiresAt,
    });
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('sets a session cookie for an active account without exposing the credential in JSON', async () => {
    identity.request.mockResolvedValue({ step: 'authenticated', session: issued });
    const response = {};
    expect(await service.verifyCode({} as never, response as never, { requestId, code: '123456' })).toEqual({
      step: 'authenticated',
    });
    expect(cookies.set).toHaveBeenCalledWith(response, issued.sessionSecret, issued.expiresAt);
  });

  it('rejects a password grant belonging to a different confirmation', async () => {
    identity.request.mockResolvedValue({
      step: 'set_password',
      requestId: 'b'.repeat(43),
      expiresAt: issued.expiresAt,
    });
    await expect(service.verifyCode({} as never, {} as never, { requestId, code: '123456' })).rejects.toThrow();
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('uses the same cookie contract after setting the initial password', async () => {
    identity.request.mockResolvedValue(issued);
    const result = await service.setPassword({} as never, {} as never, { requestId, password: 'fixture-password' });
    expect(result.userUuid).toBe(issued.userId);
    expect(result).not.toHaveProperty('sessionSecret');
    expect(cookies.set).toHaveBeenCalledTimes(1);
  });
});
