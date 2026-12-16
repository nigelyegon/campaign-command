import { IsEnum } from 'class-validator';
import { PlatformRole } from '@prisma/client';

export class UpdatePlatformRoleDto {
  @IsEnum(PlatformRole)
  platformRole!: PlatformRole;
}