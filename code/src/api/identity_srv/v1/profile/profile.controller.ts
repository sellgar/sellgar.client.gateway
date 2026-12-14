import { Controller, Get, Header, Req, UseGuards } from '@nestjs/common';

import { SessionGuard } from '../session.guard';
import { SessionRequest } from '../session.types';
import { ProfileService } from './profile.service';

@Controller('v1/auth')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get('profile')
  @Header('Cache-Control', 'private, no-store')
  get(@Req() request: SessionRequest) {
    return this.profiles.get(request.principal!.userUuid);
  }
}
