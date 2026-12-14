import { BadGatewayException, Injectable, UnauthorizedException } from '@nestjs/common';
import { isISO8601, isUUID } from 'class-validator';
import { Request, Response } from 'express';

import { IdentityGateway } from './identity.gateway';
import { SessionContextService } from './session-context.service';
import { SessionCookieService } from './session-cookie.service';
import { ClientPrincipal } from './session.types';
import { RequestCodeDto } from './dto/request-code.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { SetPasswordDto } from './dto/set-password.dto';

@Injectable()
export class SessionService {
  constructor(
    private readonly identity: IdentityGateway,
    private readonly context: SessionContextService,
    private readonly cookies: SessionCookieService,
  ) {}

  async login(req: Request, res: Response, input: { login: string; password: string }): Promise<ClientPrincipal> {
    const result = await this.identity.request('identity.customer.auth.signIn', {
      ...input,
      ...this.context.build(req),
      sessionSecret: this.cookies.read(req) ?? undefined,
    });
    const { principal, secret } = this.issued(result);
    this.cookies.set(res, secret, principal.expiresAt);
    return principal;
  }

  async requestCode(req: Request, input: RequestCodeDto) {
    const result = this.object(
      await this.identity.request('identity.customer.auth.requestCode', {
        ...input,
        ...this.context.build(req),
      }),
    );
    if (
      typeof result.requestId !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(result.requestId) ||
      typeof result.expiresAt !== 'string' ||
      !isISO8601(result.expiresAt) ||
      typeof result.retryAt !== 'string' ||
      !isISO8601(result.retryAt)
    ) {
      throw new BadGatewayException('Invalid confirmation response');
    }
    return { requestId: result.requestId, expiresAt: result.expiresAt, retryAt: result.retryAt };
  }

  async verifyCode(req: Request, res: Response, input: VerifyCodeDto) {
    const result = this.object(
      await this.identity.request('identity.customer.auth.verifyCode', {
        ...input,
        ...this.context.build(req),
        sessionSecret: this.cookies.read(req) ?? undefined,
      }),
    );
    if (
      result.step === 'set_password' &&
      result.requestId === input.requestId &&
      typeof result.expiresAt === 'string' &&
      isISO8601(result.expiresAt)
    ) {
      return { step: 'set_password' as const, requestId: input.requestId, expiresAt: result.expiresAt };
    }
    if (result.step !== 'authenticated') throw new BadGatewayException('Invalid confirmation result');
    const { principal, secret } = this.issued(result.session);
    this.cookies.set(res, secret, principal.expiresAt);
    return { step: 'authenticated' as const };
  }

  async setPassword(req: Request, res: Response, input: SetPasswordDto): Promise<ClientPrincipal> {
    const result = await this.identity.request('identity.customer.auth.setPassword', {
      ...input,
      ...this.context.build(req),
      sessionSecret: this.cookies.read(req) ?? undefined,
    });
    const { principal, secret } = this.issued(result);
    this.cookies.set(res, secret, principal.expiresAt);
    return principal;
  }

  async initialize(req: Request, res: Response): Promise<ClientPrincipal> {
    return this.resolve(req, res);
  }

  async resolve(req: Request, res: Response, options: { renew?: boolean } = {}): Promise<ClientPrincipal> {
    const renew = options.renew ?? true;
    const secret = this.cookies.read(req);
    if (!secret) throw new UnauthorizedException();
    const input = { sessionSecret: secret, ...this.context.build(req) };
    let data = this.verification(await this.identity.request('identity.session.verify', input));
    if (data.userId === null) {
      this.cookies.clear(res);
      throw new UnauthorizedException('Customer authentication is required');
    }
    if (data.status === 'renew_required' && renew) {
      const renewed = await this.identity.request('identity.session.renew', input);
      if (renewed !== null) {
        const { principal, secret } = this.issued(renewed);
        this.cookies.set(res, secret, principal.expiresAt);
        return principal;
      }
      data = this.verification(await this.identity.request('identity.session.verify', input));
    }
    if (data.status === 'renew_required' && !renew) {
      return this.principal(data.sessionId, data.userId, data.ownerUuid, data.expiresAt);
    }
    if (data.status === 'renew_required') throw new BadGatewayException('Identity did not confirm session renewal');
    if (data.status !== 'active') {
      this.cookies.clear(res);
      throw new UnauthorizedException();
    }
    return this.principal(data.sessionId, data.userId, data.ownerUuid, data.expiresAt);
  }

  async logout(req: Request, res: Response): Promise<void> {
    const context = this.context.build(req);
    const secret = this.cookies.read(req);
    if (secret) await this.identity.request('identity.session.revoke', { sessionSecret: secret, ...context });
    this.cookies.clear(res);
  }

  private issued(input: unknown): { principal: ClientPrincipal; secret: string } {
    const result = this.object(input);
    if (result.userId === null) throw new UnauthorizedException('Customer authentication is required');
    if (typeof result.sessionSecret !== 'string' || !result.sessionSecret)
      throw new BadGatewayException('Invalid Identity session response');
    return {
      principal: this.principal(result.uuid, result.userId, result.ownerUuid, result.expiresAt),
      secret: result.sessionSecret,
    };
  }

  private verification(input: unknown): Record<string, unknown> {
    const data = this.object(this.object(input).data);
    if (
      typeof data.status !== 'string' ||
      !['active', 'renew_required', 'invalid', 'revoked', 'expired'].includes(data.status)
    )
      throw new BadGatewayException('Invalid Identity verification response');
    return data;
  }

  private object(input: unknown): Record<string, unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadGatewayException('Invalid Identity response');
    return input as Record<string, unknown>;
  }

  private principal(sessionUuid: unknown, userUuid: unknown, ownerUuid: unknown, expiresAt: unknown): ClientPrincipal {
    if (
      !isUUID(sessionUuid) ||
      !isUUID(userUuid) ||
      !isUUID(ownerUuid) ||
      typeof expiresAt !== 'string' ||
      !isISO8601(expiresAt) ||
      Date.parse(expiresAt) <= Date.now()
    ) {
      throw new BadGatewayException('Invalid Identity principal');
    }
    return {
      sessionUuid: sessionUuid as string,
      userUuid: userUuid as string,
      ownerUuid: ownerUuid as string,
      expiresAt,
    };
  }
}
