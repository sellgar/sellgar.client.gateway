import { Body, Controller, Get, Header, Patch, Req, UseGuards } from '@nestjs/common';

import { SessionGuard } from '../session.guard';
import { SessionRequest } from '../session.types';
import { ProfileService } from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Controller('v1/auth')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get('profile')
  @Header('Cache-Control', 'private, no-store')
  get(@Req() request: SessionRequest) {
    return this.profiles.get(request.principal!.userUuid);
  }

  @Patch('profile')
  @Header('Cache-Control', 'private, no-store')
  update(@Req() request: SessionRequest, @Body() input: UpdateProfileDto) {
    return this.profiles.update(request.principal!.userUuid, input);
  }
}
