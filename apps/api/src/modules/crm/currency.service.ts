/**
 * CurrencyService — tenant-scoped currency conversion using stored exchange rates.
 *
 * Looks up the most recent ExchangeRate record for a given currency pair whose
 * effectiveDate ≤ today. Falls back gracefully:
 *   - If fromCurrency === toCurrency → rate is 1.0 (no conversion needed)
 *   - If no rate found → logs a warning and returns the original amount unchanged
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { ExchangeRate } from './entities/exchange-rate.entity';

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);

  constructor(
    @InjectRepository(ExchangeRate)
    private readonly exchangeRateRepository: Repository<ExchangeRate>,
  ) {}

  /**
   * Look up the exchange rate from `from` → `to` for a given tenant.
   * Returns the rate value, or null if not found.
   */
  async getRate(
    tenantId: string,
    from: string,
    to: string,
  ): Promise<number | null> {
    if (from === to) {
      return 1;
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999); // include all of today

    const record = await this.exchangeRateRepository.findOne({
      where: {
        tenantId,
        fromCurrency: from.toUpperCase(),
        toCurrency: to.toUpperCase(),
        effectiveDate: LessThanOrEqual(today),
      },
      order: { effectiveDate: 'DESC' },
    });

    return record ? Number(record.rate) : null;
  }

  /**
   * Convert an amount from one currency to another.
   *
   * @param amount   The amount to convert
   * @param from     Source currency code (ISO 4217)
   * @param to       Target currency code (ISO 4217)
   * @param tenantId Tenant's ID (rates are per-tenant)
   * @returns        Converted amount, or original amount if no rate is found
   */
  async convert(
    amount: number,
    from: string,
    to: string,
    tenantId: string,
  ): Promise<number> {
    if (from.toUpperCase() === to.toUpperCase() || amount === 0) {
      return amount;
    }

    const rate = await this.getRate(tenantId, from, to);

    if (rate === null) {
      this.logger.warn(
        `No exchange rate found for ${from}→${to} (tenant: ${tenantId}). ` +
          `Using original amount (1:1 fallback).`,
      );
      return amount;
    }

    return amount * rate;
  }

  /**
   * Batch-convert a list of { amount, currency } pairs to a single target currency.
   * Runs rate lookups in parallel (one per unique currency pair).
   */
  async convertBatch(
    items: Array<{ amount: number; currency: string }>,
    targetCurrency: string,
    tenantId: string,
  ): Promise<number[]> {
    // Collect unique source currencies
    const uniqueCurrencies = [...new Set(items.map((i) => i.currency))];

    // Fetch all needed rates in parallel
    const rateMap = new Map<string, number | null>();
    await Promise.all(
      uniqueCurrencies.map(async (from) => {
        const rate = await this.getRate(tenantId, from, targetCurrency);
        rateMap.set(from, rate);
      }),
    );

    return items.map(({ amount, currency }) => {
      if (
        currency.toUpperCase() === targetCurrency.toUpperCase() ||
        amount === 0
      ) {
        return amount;
      }
      const rate = rateMap.get(currency);
      if (rate === null || rate === undefined) {
        this.logger.warn(
          `No exchange rate found for ${currency}→${targetCurrency} (tenant: ${tenantId}). ` +
            `Using 1:1 fallback for amount: ${amount}.`,
        );
        return amount;
      }
      return amount * rate;
    });
  }
}
