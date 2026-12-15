import { randomUUID } from 'node:crypto';
import { BadGatewayException } from '@nestjs/common';

import { ProfileService } from './profile.service';

const userUuid = randomUUID();
const person = { uuid: randomUUID(), name: 'Buyer', surname: null, patronymic: null, birthday: null, sex: null };

describe('Current customer profile', () => {
  const identity = { request: jest.fn() };
  const service = new ProfileService(identity as never);

  beforeEach(() => jest.resetAllMocks());

  it('reads the customer profile by the authenticated account and excludes credentials', async () => {
    identity.request.mockResolvedValue({ ...person, login: 'private', password: 'private', accountUuid: userUuid });
    expect(await service.get(userUuid)).toEqual({ user: { uuid: userUuid }, person });
    expect(identity.request).toHaveBeenCalledWith('identity.customer.profile.get', { accountUuid: userUuid });
  });

  it('allows an account without a filled profile', async () => {
    identity.request.mockResolvedValue(null);
    expect(await service.get(userUuid)).toEqual({ user: { uuid: userUuid }, person: null });
  });

  it('rejects a malformed upstream result instead of treating it as an anonymous user', async () => {
    identity.request.mockResolvedValue({ ...person, uuid: 'invalid' });
    await expect(service.get(userUuid)).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('does not hide infrastructure failures', async () => {
    const failure = new Error('RabbitMQ unavailable');
    identity.request.mockRejectedValue(failure);
    await expect(service.get(userUuid)).rejects.toBe(failure);
  });

  it('updates the current account through Identity and validates the same public profile', async () => {
    identity.request.mockResolvedValue({ ...person, name: 'Updated', accountUuid: 'private', login: 'private' });
    expect(await service.update(userUuid, { name: 'Updated' })).toEqual({
      user: { uuid: userUuid },
      person: { ...person, name: 'Updated' },
    });
    expect(identity.request).toHaveBeenCalledWith(
      'identity.customer.profile.update',
      expect.objectContaining({ accountUuid: userUuid, name: 'Updated' }),
    );
  });

  it('does not accept a missing saved profile as success', async () => {
    identity.request.mockResolvedValue(null);
    await expect(service.update(userUuid, { name: 'Updated' })).rejects.toBeInstanceOf(BadGatewayException);
  });
});
