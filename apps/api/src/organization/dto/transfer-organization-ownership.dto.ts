import { IsUUID } from 'class-validator';

export class TransferOrganizationOwnershipDto {
  @IsUUID('4')
  targetMemberId!: string;
}