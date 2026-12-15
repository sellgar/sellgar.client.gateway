import { randomUUID } from 'node:crypto';
import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { SessionService } from '../session.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

const principal = {
  userUuid: randomUUID(),
  ownerUuid: randomUUID(),
  sessionUuid: randomUUID(),
  expiresAt: '2099-01-01',
};

describe('GET /v1/auth/profile', () => {
  let app: INestApplication;
  const sessions = { resolve: jest.fn() };
  const profiles = { get: jest.fn(), update: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [
        { provide: SessionService, useValue: sessions },
        { provide: ProfileService, useValue: profiles },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
  });
  beforeEach(() => jest.resetAllMocks());
  afterAll(() => app.close());

  it('uses only the verified account, regardless of supplied query identifiers', async () => {
    sessions.resolve.mockImplementation(async (_req, res) => {
      res.cookie('session', 'renewed', { httpOnly: true });
      return principal;
    });
    profiles.get.mockResolvedValue({ user: { uuid: principal.userUuid }, person: null });
    const response = await request(app.getHttpServer())
      .get('/v1/auth/profile?userUuid=other&accountUuid=other')
      .expect(200);
    expect(profiles.get).toHaveBeenCalledWith(principal.userUuid);
    expect(response.body).toEqual({ user: { uuid: principal.userUuid }, person: null });
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body).not.toHaveProperty('ownerUuid');
  });

  it('does not load a profile without a verified customer session', async () => {
    sessions.resolve.mockRejectedValue(new UnauthorizedException());
    await request(app.getHttpServer()).get('/v1/auth/profile').expect(401);
    expect(profiles.get).not.toHaveBeenCalled();
  });

  it('updates only the verified customer and returns the saved profile without caching', async () => {
    sessions.resolve.mockResolvedValue(principal);
    const body = { name: ' Анна ', surname: ' ', birthday: '2000-02-29', sex: null };
    const saved = { user: { uuid: principal.userUuid }, person: { name: 'Анна' } };
    profiles.update.mockResolvedValue(saved);
    const response = await request(app.getHttpServer()).patch('/v1/auth/profile').send(body).expect(200);
    expect(profiles.update).toHaveBeenCalledWith(principal.userUuid, {
      name: 'Анна',
      surname: null,
      birthday: '2000-02-29',
      sex: null,
    });
    expect(response.body).toEqual(saved);
    expect(response.headers['cache-control']).toBe('private, no-store');
  });

  it.each([
    { name: 42 },
    { surname: 'a'.repeat(257) },
    { birthday: '2025-02-29' },
    { birthday: '2000-01-01T12:00:00Z' },
    { sex: 'invalid' },
  ])('rejects invalid or forged profile input %j before Identity', async (input) => {
    sessions.resolve.mockResolvedValue(principal);
    await request(app.getHttpServer()).patch('/v1/auth/profile').send(input).expect(400);
    expect(profiles.update).not.toHaveBeenCalled();
  });

  it('ignores forged identifiers and keeps the verified account for updates', async () => {
    sessions.resolve.mockResolvedValue(principal);
    profiles.update.mockResolvedValue({ user: { uuid: principal.userUuid }, person: null });
    await request(app.getHttpServer())
      .patch('/v1/auth/profile')
      .send({
        accountUuid: randomUUID(),
        userUuid: randomUUID(),
        uuid: randomUUID(),
        name: 'Current account',
      })
      .expect(200);
    expect(profiles.update).toHaveBeenCalledWith(principal.userUuid, { name: 'Current account' });
  });

  it('does not update a profile without a customer session', async () => {
    sessions.resolve.mockRejectedValue(new UnauthorizedException());
    await request(app.getHttpServer()).patch('/v1/auth/profile').send({ name: 'Other' }).expect(401);
    expect(profiles.update).not.toHaveBeenCalled();
  });
});
