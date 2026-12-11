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

import { PersonnelService } from './personnel.service';

import { CreatePersonnelDto } from './dto/create-personnel.dto';
import { UpdatePersonnelDto } from './dto/update-personnel.dto';
import { PersonnelQueryDto } from './dto/personnel-query.dto';
import { DeletePersonnelDto } from './dto/delete-personnel.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

import { CampaignPermissionsGuard } from '../campaign-access/guards/campaign-permissions.guard';
import { RequirePermissions } from '../campaign-access/decorators/require-permissions.decorator';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('campaigns/:campaignId/personnel')
@UseGuards(JwtAuthGuard, CampaignPermissionsGuard)
export class PersonnelController {
  constructor(
    private readonly personnelService: PersonnelService,
  ) {}

  @Post()
  @RequirePermissions('personnel.create')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Body() dto: CreatePersonnelDto,
  ) {
    return this.personnelService.create(
      req.user.userId,
      campaignId,
      dto,
    );
  }

  @Get()
  @RequirePermissions('personnel.view')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() query: PersonnelQueryDto,
  ) {
    return this.personnelService.findAll(
      req.user.userId,
      campaignId,
      query,
    );
  }

  @Get('deleted')
  @RequirePermissions('personnel.restore')
  findDeleted(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query() query: PersonnelQueryDto,
  ) {
    return this.personnelService.findDeleted(
      req.user.userId,
      campaignId,
      query,
    );
  }

  @Get(':personnelId')
  @RequirePermissions('personnel.view')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
  ) {
    return this.personnelService.findOne(
      req.user.userId,
      campaignId,
      personnelId,
    );
  }

  @Patch(':personnelId')
  @RequirePermissions('personnel.update')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
    @Body() dto: UpdatePersonnelDto,
  ) {
    return this.personnelService.update(
      req.user.userId,
      campaignId,
      personnelId,
      dto,
    );
  }

  @Patch(':personnelId/activate')
  @RequirePermissions('personnel.update')
  activate(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
  ) {
    return this.personnelService.activate(
      req.user.userId,
      campaignId,
      personnelId,
    );
  }

  @Patch(':personnelId/deactivate')
  @RequirePermissions('personnel.deactivate')
  deactivate(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
  ) {
    return this.personnelService.deactivate(
      req.user.userId,
      campaignId,
      personnelId,
    );
  }

  @Delete(':personnelId')
  @RequirePermissions('personnel.delete')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
    @Body() dto: DeletePersonnelDto = {},
  ) {
    return this.personnelService.remove(
      req.user.userId,
      campaignId,
      personnelId,
      dto.reason,
    );
  }

  @Patch(':personnelId/restore')
  @RequirePermissions('personnel.restore')
  restore(
    @Req() req: AuthenticatedRequest,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Param('personnelId', ParseUUIDPipe) personnelId: string,
  ) {
    return this.personnelService.restore(
      req.user.userId,
      campaignId,
      personnelId,
    );
  }
}