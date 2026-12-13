import { Controller, Get, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { FieldOperationsMapService } from './field-operations-map.service';

type AuthedRequest = { user: AuthenticatedUser };

@Controller('campaigns/:campaignId/field-operations/map')
@UseGuards(JwtAuthGuard)
export class FieldOperationsMapController {
  constructor(private readonly service: FieldOperationsMapService) {}

  @Get()
  getMap(
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.service.getMap(campaignId, req.user.userId);
  }
}