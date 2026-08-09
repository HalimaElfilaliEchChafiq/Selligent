import { PartialType, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { CreateOpportunityDto } from './create-opportunity.dto';
import { OpportunityStatus } from '../entities/opportunity.entity';

export class UpdateOpportunityDto extends PartialType(CreateOpportunityDto) {
  @ApiPropertyOptional({
    enum: OpportunityStatus,
    description: 'Current status of the opportunity',
  })
  @IsOptional()
  @IsEnum(OpportunityStatus)
  status?: OpportunityStatus;

  @ApiPropertyOptional({
    description: 'Reason for losing the opportunity (if applicable)',
  })
  @IsOptional()
  @IsString()
  lostReason?: string;
}
