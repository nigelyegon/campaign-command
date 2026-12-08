import { Body, Controller, Get, Post, Req, UseGuards, Param } from '@nestjs/common';
import { CampaignService } from './campaign.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { Request } from 'express';

@Controller('campaigns')
@UseGuards(JwtAuthGuard)
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  @Post()
  async create(@Req() req: Request & { user: AuthenticatedUser }, @Body() dto: CreateCampaignDto) {
    return this.campaignService.create(req.user.userId, dto);
  }

  @Get()
  async findAll(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.campaignService.findAllForUser(req.user.userId);
  }

  @Get(':id')
  async findOne(@Req() req: Request & { user: AuthenticatedUser }, @Param('id') id: string) {
    return this.campaignService.findOne(req.user.userId, id);
  }
}