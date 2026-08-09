/**
 * ExchangeRatesService — CRUD for tenant-scoped exchange rates.
 *
 * Tenants manage their own currency rates, which are used by CurrencyService
 * to convert opportunity values in pipeline analytics.
 */
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExchangeRate } from './entities/exchange-rate.entity';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';
import { ListExchangeRatesQueryDto } from './dto/list-exchange-rates-query.dto';
import { PaginationMeta, SortOrder } from '../../common/dto/pagination.dto';

@Injectable()
export class ExchangeRatesService {
  constructor(
    @InjectRepository(ExchangeRate)
    private readonly exchangeRateRepository: Repository<ExchangeRate>,
  ) {}

  async findAll(tenantId: string, query: ListExchangeRatesQueryDto) {
    const {
      page = 1,
      pageSize = 50,
      sortBy = 'effectiveDate',
      sortOrder = SortOrder.DESC,
      fromCurrency,
      toCurrency,
    } = query;

    const qb = this.exchangeRateRepository
      .createQueryBuilder('rate')
      .where('rate.tenantId = :tenantId', { tenantId });

    if (fromCurrency) {
      qb.andWhere('rate.fromCurrency = :fromCurrency', {
        fromCurrency: fromCurrency.toUpperCase(),
      });
    }

    if (toCurrency) {
      qb.andWhere('rate.toCurrency = :toCurrency', {
        toCurrency: toCurrency.toUpperCase(),
      });
    }

    const allowedSortFields = [
      'effectiveDate',
      'fromCurrency',
      'toCurrency',
      'rate',
      'createdAt',
    ];
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : 'effectiveDate';
    qb.orderBy(`rate.${safeSortBy}`, sortOrder);

    const [items, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    const totalPages = Math.ceil(total / pageSize);

    const meta: PaginationMeta = {
      total,
      page,
      pageSize,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };

    return { data: items, meta };
  }

  async findById(id: string, tenantId: string): Promise<ExchangeRate> {
    const rate = await this.exchangeRateRepository.findOne({
      where: { id, tenantId },
    });

    if (!rate) {
      throw new NotFoundException('Exchange rate not found');
    }

    return rate;
  }

  async create(
    tenantId: string,
    dto: CreateExchangeRateDto,
  ): Promise<ExchangeRate> {
    const fromCurrency = dto.fromCurrency.toUpperCase();
    const toCurrency = dto.toCurrency.toUpperCase();

    if (fromCurrency === toCurrency) {
      throw new BadRequestException(
        'fromCurrency and toCurrency must be different',
      );
    }

    // Check if an identical effective-date entry already exists (upsert semantics)
    const existing = await this.exchangeRateRepository.findOne({
      where: {
        tenantId,
        fromCurrency,
        toCurrency,
        effectiveDate: new Date(dto.effectiveDate),
      },
    });

    if (existing) {
      // Update the existing rate for this date instead of creating a duplicate
      existing.rate = dto.rate;
      return this.exchangeRateRepository.save(existing);
    }

    const rate = this.exchangeRateRepository.create({
      ...dto,
      fromCurrency,
      toCurrency,
      tenantId,
    });

    return this.exchangeRateRepository.save(rate);
  }

  async remove(id: string, tenantId: string): Promise<void> {
    const rate = await this.findById(id, tenantId);
    await this.exchangeRateRepository.remove(rate);
  }
}
