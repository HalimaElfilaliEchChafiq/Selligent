/**
 * GdprController — REST endpoints for GDPR data rights.
 *
 * All routes require a valid JWT (JwtAuthGuard global default).
 * Tenant isolation is enforced in GdprService.
 *
 * Routes:
 *  GET    /api/v1/gdpr/export           — Article 20: portability export
 *  DELETE /api/v1/gdpr/erase/:id        — Article 17: right to erasure
 */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { GdprService } from './gdpr.service';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';

@ApiTags('GDPR')
@Controller('gdpr')
@ApiBearerAuth('accessToken')
export class GdprController {
  constructor(private readonly gdprService: GdprService) {}

  /**
   * Export all tenant prospect data as JSON (Article 20 — data portability).
   * Response is streamed as a downloadable JSON file.
   */
  @Get('export')
  @Permissions('gdpr:export')
  @ApiOperation({
    summary: 'Export all tenant data (GDPR Art.20)',
    description:
      'Returns a structured JSON export of all prospect data belonging to the authenticated tenant.',
  })
  @ApiResponse({ status: 200, description: 'JSON file download' })
  async export(
    @CurrentTenant() tenantId: string,
    @Res() res: Response,
  ): Promise<void> {
    const data = await this.gdprService.exportTenantData(tenantId);
    const filename = `selligent-gdpr-export-${tenantId}-${new Date().toISOString().split('T')[0]}.json`;
    res
      .setHeader('Content-Type', 'application/json')
      .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      .status(HttpStatus.OK)
      .send(JSON.stringify(data, null, 2));
  }

  /**
   * Anonymise a single prospect's PII (Article 17 — right to erasure).
   * Preserves non-personal aggregate analytics fields.
   */
  @Delete('erase/:id')
  @Permissions('gdpr:erase')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Erase prospect PII (GDPR Art.17)',
    description:
      'Anonymises personally identifiable information for the specified prospect. ' +
      'Non-personal fields (source, status, AI score) are preserved for analytics.',
  })
  @ApiParam({ name: 'id', description: 'Prospect UUID' })
  @ApiResponse({
    status: 200,
    description: 'Anonymisation result with list of affected fields',
  })
  async erase(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) prospectId: string,
  ) {
    return this.gdprService.eraseProspect(tenantId, prospectId);
  }
}
