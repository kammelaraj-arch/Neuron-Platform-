import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { AuthService, type Principal } from '../auth/auth.service';

// Incoming connection requests for the signed-in user — they see WHO is asking (name + photo +
// relationship + offered sharing level) and accept or decline. Matched to the user by their
// email's blind index; the requester's identity is resolved from the request's fromPersonId.
@Controller('requests')
@UseGuards(AuthGuard)
export class RequestsController {
  constructor(private readonly auth: AuthService) {}

  @Get('incoming')
  incoming(@CurrentUser() p: Principal) {
    return this.auth.incomingRequests(p);
  }

  @Post(':id/accept')
  accept(@CurrentUser() p: Principal, @Param('id') id: string) {
    return this.auth.acceptRequest(p, id);
  }

  @Post(':id/decline')
  decline(@CurrentUser() p: Principal, @Param('id') id: string) {
    return this.auth.declineRequest(p, id);
  }
}
