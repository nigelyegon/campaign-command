import { IsArray, IsUUID, ArrayUnique } from 'class-validator';

export class SetCampaignRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  roleIds!: string[];
}