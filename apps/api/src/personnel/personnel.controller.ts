import {
  Body, Controller, Delete, Get, Param, Post, Req, UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PersonnelService } from './personnel.service';
import { CreatePersonnelDto } from './dto/create-personnel.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

@Controller('campaigns/:campaignId/personnel')
@UseGuards(JwtAuthGuard)
export class PersonnelController {
  constructor(private readonly personnelService: PersonnelService) {}

  @Post()
  create(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Body() dto: CreatePersonnelDto,
  ) {
    return this.personnelService.create(req.user.userId, campaignId, dto);
  }

  @Get()
  findAll(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
  ) {
    return this.personnelService.findAll(req.user.userId, campaignId);
  }

  @Delete(':personnelId')
  remove(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('campaignId') campaignId: string,
    @Param('personnelId') personnelId: string,
  ) {
    return this.personnelService.remove(req.user.userId, campaignId, personnelId);
  }
}