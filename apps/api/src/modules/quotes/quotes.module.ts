/**
 * QuotesModule — quote lifecycle management.
 *
 * Features:
 *  - Quote CRUD with auto-calculated line item totals
 *  - Sequential per-tenant numbering (QT-YYYY-NNNN)
 *  - PDF generation (PDFKit) with branded layout
 *  - Email delivery with PDF attachment (nodemailer)
 *  - Status machine: draft → sent → viewed → accepted | rejected | expired
 *  - Public prospect view via unique token
 *  - AI tool integration: createFromContext() for conversation-driven quotes
 *
 * Exports:
 *  - QuotesService  (for AI module, conversations module)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Quote } from './entities/quote.entity';
import { QuoteLineItem } from './entities/quote-line-item.entity';

import { QuotesService } from './quotes.service';
import { QuotePdfService } from './quote-pdf.service';

import { QuotesController } from './quotes.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Quote, QuoteLineItem])],
  controllers: [QuotesController],
  providers: [QuotesService, QuotePdfService],
  exports: [QuotesService],
})
export class QuotesModule {}
