import { SetMetadata } from '@nestjs/common';

export const REQUIRED_CAMPAIGN_PERMISSIONS =
  'required_campaign_permissions';

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_CAMPAIGN_PERMISSIONS, permissions);