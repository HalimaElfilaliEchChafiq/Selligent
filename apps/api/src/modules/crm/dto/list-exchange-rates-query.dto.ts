import { IsOptional, IsString, Length } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListExchangeRatesQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Filter by source currency code (ISO 4217)',
    example: 'USD',
  })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  fromCurrency?: string;

  @ApiPropertyOptional({
    description: 'Filter by target currency code (ISO 4217)',
    example: 'EUR',
  })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  toCurrency?: string;
}
