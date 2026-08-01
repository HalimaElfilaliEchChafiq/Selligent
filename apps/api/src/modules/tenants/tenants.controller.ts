/**
 * Tenants controller (stub).
 * Exposes tenant management endpoints (admin-only).
 * Zero business logic — delegates to TenantsService.
 * TODO: Implement in Step 3.x
 */
import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  // TODO: GET    /tenants/:id
  // TODO: PATCH  /tenants/:id
  // TODO: POST   /tenants/:id/suspend
  // TODO: GET    /tenants/:id/usage
}
