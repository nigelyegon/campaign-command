import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Request } from 'express';

import { OrganizationService } from './organization.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { AddOrganizationMemberDto } from './dto/add-organization-member.dto';
import { UpdateOrganizationMemberRoleDto } from './dto/update-organization-member-role.dto';
import { TransferOrganizationOwnershipDto } from './dto/transfer-organization-ownership.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('organizations')
@UseGuards(JwtAuthGuard)
export class OrganizationController {
  constructor(
    private readonly organizationService: OrganizationService,
  ) {}

  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateOrganizationDto,
  ) {
    return this.organizationService.create(
      req.user.userId,
      dto,
    );
  }

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.organizationService.findAllForUser(
      req.user.userId,
    );
  }

  @Get(':id/members')
  findMembers(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.organizationService.findMembersForUser(
      req.user.userId,
      id,
    );
  }

  @Post(':id/members')
  addMember(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AddOrganizationMemberDto,
  ) {
    return this.organizationService.addExistingMember(
      req.user.userId,
      id,
      dto,
    );
  }

  @Patch(':id/members/:memberId/role')
  updateMemberRole(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
    @Body() dto: UpdateOrganizationMemberRoleDto,
  ) {
    return this.organizationService.updateMemberRole(
      req.user.userId,
      id,
      memberId,
      dto,
    );
  }

  @Patch(':id/members/:memberId/suspend')
  suspendMember(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
  ) {
    return this.organizationService.suspendMember(
      req.user.userId,
      id,
      memberId,
    );
  }

  @Patch(':id/members/:memberId/reactivate')
  reactivateMember(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
  ) {
    return this.organizationService.reactivateMember(
      req.user.userId,
      id,
      memberId,
    );
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('memberId', new ParseUUIDPipe({ version: '4' })) memberId: string,
  ) {
    return this.organizationService.removeMember(
      req.user.userId,
      id,
      memberId,
    );
  }

  @Post(':id/transfer-ownership')
  transferOwnership(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: TransferOrganizationOwnershipDto,
  ) {
    return this.organizationService.transferOwnership(
      req.user.userId,
      id,
      dto.targetMemberId,
    );
  }

  @Get(':id/audit')
  findAuditEvents(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.organizationService.findAuditEvents(
      req.user.userId,
      id,
    );
  }

  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.organizationService.findOneForUser(
      req.user.userId,
      id,
    );
  }
}