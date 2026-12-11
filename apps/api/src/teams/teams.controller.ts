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

import { TeamsService } from './teams.service';

import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { TeamQueryDto } from './dto/team-query.dto';
import { AddTeamMemberDto } from './dto/add-team-member.dto';
import { DeleteTeamDto } from './dto/delete-team.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

import { CampaignPermissionsGuard } from '../campaign-access/guards/campaign-permissions.guard';
import { RequirePermissions } from '../campaign-access/decorators/require-permissions.decorator';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('campaigns/:campaignId/teams')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class TeamsController {
  constructor(
    private readonly teamsService: TeamsService,
  ) {}

  @Post()
  @RequirePermissions('teams.create')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Body() dto: CreateTeamDto,
  ) {
    return this.teamsService.create(
      req.user.userId,
      campaignId,
      dto,
    );
  }

  @Get()
  @RequirePermissions('teams.view')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() query: TeamQueryDto,
  ) {
    return this.teamsService.findAll(
      req.user.userId,
      campaignId,
      query,
    );
  }

  @Get(':teamId')
  @RequirePermissions('teams.view')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ) {
    return this.teamsService.findOne(
      req.user.userId,
      campaignId,
      teamId,
    );
  }

  @Patch(':teamId')
  @RequirePermissions('teams.update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teamsService.update(
      req.user.userId,
      campaignId,
      teamId,
      dto,
    );
  }

  @Post(':teamId/members')
  @RequirePermissions('teams.update')
  addMember(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Body() dto: AddTeamMemberDto,
  ) {
    return this.teamsService.addMember(
      req.user.userId,
      campaignId,
      teamId,
      dto.personnelId,
    );
  }

  @Delete(':teamId/members/:personnelId')
  @RequirePermissions('teams.update')
  removeMember(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
  ) {
    return this.teamsService.removeMember(
      req.user.userId,
      campaignId,
      teamId,
      personnelId,
    );
  }

  @Delete(':teamId')
  @RequirePermissions('teams.delete')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Body() dto: DeleteTeamDto = {},
  ) {
    return this.teamsService.remove(
      req.user.userId,
      campaignId,
      teamId,
      dto.reason,
    );
  }
}
