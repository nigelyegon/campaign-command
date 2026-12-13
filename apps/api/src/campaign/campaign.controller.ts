import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { CampaignService } from './campaign.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

type AuthedRequest = Request & { user: AuthenticatedUser };

@Controller('campaigns')
@UseGuards(JwtAuthGuard)
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  // ─── Create ─────────────────────────────────────────────────────

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.campaignService.create(req.user.userId, dto);
  }

  // ─── List (active or deleted) ───────────────────────────────────

  @Get()
  findAll(
    @Req() req: AuthedRequest,
    @Query('deleted') deleted?: string,
  ) {
    return this.campaignService.findAllForUser(
      req.user.userId,
      deleted === 'true',
    );
  }

  // ─── Get one ────────────────────────────────────────────────────

  @Get(':id')
  findOne(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.campaignService.findOne(req.user.userId, id);
  }

  // ─── Restore (specific — before generic @Patch(':id')) ──────────

  @Patch(':id/restore')
  restore(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.campaignService.restore(id, req.user.userId);
  }

  // ─── Update (edit campaign) ─────────────────────────────────────

  @Patch(':id')
  update(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.campaignService.update(req.user.userId, id, dto);
  }

  // ─── Soft delete ────────────────────────────────────────────────

  @Delete(':id')
  softDelete(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body?: { reason?: string },
  ) {
    return this.campaignService.softDelete(
      id,
      req.user.userId,
      body?.reason,
    );
  }
}