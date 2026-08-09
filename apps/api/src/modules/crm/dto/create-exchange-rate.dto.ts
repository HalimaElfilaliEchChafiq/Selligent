import {
  IsDateString,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

@ValidatorConstraint({ name: 'currenciesAreDifferent', async: false })
class CurrenciesAreDifferent implements ValidatorConstraintInterface {
  validate(toCurrency: string, args: ValidationArguments): boolean {
    const dto = args.object as CreateExchangeRateDto;
    return dto.fromCurrency !== toCurrency;
  }

  defaultMessage(): string {
    return 'fromCurrency and toCurrency must be different';
  }
}

export class CreateExchangeRateDto {
  @ApiProperty({
    description: 'Source currency code (ISO 4217)',
    example: 'USD',
    minLength: 3,
    maxLength: 3,
  })
  @IsString()
  @Length(3, 3)
  fromCurrency!: string;

  @ApiProperty({
    description: 'Target currency code (ISO 4217)',
    example: 'EUR',
    minLength: 3,
    maxLength: 3,
  })
  @IsString()
  @Length(3, 3)
  @Validate(CurrenciesAreDifferent)
  toCurrency!: string;

  @ApiProperty({
    description:
      'Exchange rate: 1 unit of fromCurrency = rate units of toCurrency',
    example: 0.92,
    minimum: 0.000001,
  })
  @IsNumber()
  @Min(0.000001)
  @Max(1_000_000)
  rate!: number;

  @ApiProperty({
    description: 'Date from which this rate is effective (YYYY-MM-DD)',
    example: '2025-01-01',
  })
  @IsDateString()
  effectiveDate!: string;
}
