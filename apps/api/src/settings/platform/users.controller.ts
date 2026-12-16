import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PlatformRole } from '@prisma/client';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PlatformRolesGuard } from '../../auth/guards/platform-roles.guard';
import { PlatformRoles } from '../../auth/decorators/platform-roles.decorator';
import { UpdatePlatformRoleDto } from '../dto/update-platform-role.dto';
import { PlatformUsersService } from './users.service';

@Controller('settings/platform/users')
@UseGuards(JwtAuthGuard, PlatformRolesGuard)
@PlatformRoles(PlatformRole.SUPER_ADMIN)
export class PlatformUsersController {
  constructor(private readonly users: PlatformUsersService) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('role', new ParseEnumPipe(PlatformRole, { optional: true }))
    role?: PlatformRole,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.users.list({
      search,
      role,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Patch(':userId/platform-role')
  setPlatformRole(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() dto: UpdatePlatformRoleDto,
  ) {
    return this.users.setPlatformRole(userId, dto);
  }
}