import {
  IsEmail,
  IsEnum,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { OrganizationRole } from '@prisma/client';

export class AddOrganizationMemberDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole;
}