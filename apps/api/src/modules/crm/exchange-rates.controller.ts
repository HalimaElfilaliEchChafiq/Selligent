/**
 * ExchangeRatesController — REST endpoints for managing tenant currency exchange rates.
 *
 * Exchange rates are used by CurrencyService to convert opportunity values to
 * the tenant's base currency when computing pipeline analytics.
 *
 * Endpoints:
 *   GET    /api/v1/currency/rates         — List tenant's exchange rates (paginated)
 *   POST   /api/v1/currency/rates         — Create or update a rate for a specific date
 *   DELETE /api/v1/currency/rates/:id     — Remove a rate entry
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { ExchangeRatesService } from './exchange-rates.service';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';
import { ListExchangeRatesQueryDto } from './dto/list-exchange-rates-query.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

@ApiTags('Currency')
@Controller('currency/rates')
@ApiBearerAuth('accessToken')
export class ExchangeRatesController {
  constructor(private readonly exchangeRatesService: ExchangeRatesService) {}

  @Get()
  @Permissions('pipeline:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List tenant exchange rates' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of exchange rate entries',
  })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListExchangeRatesQueryDto,
  ) {
    return this.exchangeRatesService.findAll(tenantId, query);
  }

  @Post()
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create or update an exchange rate',
    description:
      'Creates a new exchange rate entry. If an entry already exists for the same ' +
      'currency pair and effective date, it updates the rate value (upsert semantics).',
  })
  @ApiResponse({
    status: 201,
    description: 'Exchange rate created or updated',
  })
  async create(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateExchangeRateDto,
  ) {
    return this.exchangeRatesService.create(tenantId, dto);
  }

  @Delete(':id')
  @Permissions('pipeline:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an exchange rate entry' })
  @ApiResponse({ status: 204, description: 'Exchange rate deleted' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    await this.exchangeRatesService.remove(id, tenantId);
  }
}
