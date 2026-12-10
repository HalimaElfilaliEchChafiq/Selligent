/**
 * QuotesController — REST endpoints for quote management.
 *
 * Base: /api/v1/quotes
 *
 * Auth routes (JWT required):
 *  GET    /quotes                  — paginated list with filters
 *  POST   /quotes                  — create quote
 *  GET    /quotes/:id              — get one with line items
 *  PATCH  /quotes/:id              — update draft
 *  DELETE /quotes/:id              — soft-delete
 *  POST   /quotes/:id/send         — send + email PDF
 *  POST   /quotes/:id/accept       — mark accepted
 *  POST   /quotes/:id/reject       — mark rejected (body: { reason })
 *  GET    /quotes/:id/pdf          — download PDF
 *  POST   /quotes/:id/resend-email — resend email with PDF
 *
 * Public route (no auth — prospect view link):
 *  GET    /quotes/public/:token    — view + mark as viewed
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { QuotesService } from './quotes.service';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { ListQuotesQueryDto } from './dto/list-quotes-query.dto';
import { RejectQuoteDto } from './dto/reject-quote.dto';
import { AcceptQuotePublicDto } from './dto/accept-quote-public.dto';

interface RequestUser {
  id: string;
  tenantId: string;
}

@ApiTags('Quotes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  // ─── CRUD ──────────────────────────────────────────────────────────────────

  @Post()
  @ApiOperation({ summary: 'Create a new quote (draft)' })
  create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateQuoteDto,
  ) {
    return this.quotesService.create(tenantId, dto, user?.id);
  }

  @Get()
  @ApiOperation({ summary: 'List quotes with filters and pagination' })
  findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListQuotesQueryDto,
  ) {
    return this.quotesService.findAll(tenantId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a quote with line items' })
  findOne(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.quotesService.findOne(tenantId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a draft quote (replaces line items if provided)',
  })
  update(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuoteDto,
  ) {
    return this.quotesService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a draft, rejected, or expired quote' })
  remove(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.quotesService.remove(tenantId, id);
  }

  // ─── Status transitions ─────────────────────────────────────────────────────

  @Post(':id/send')
  @ApiOperation({ summary: 'Send the quote by email (draft → sent)' })
  send(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.quotesService.send(tenantId, id);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Mark quote as accepted (sent/viewed → accepted)' })
  accept(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.quotesService.accept(tenantId, id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Mark quote as rejected (sent/viewed → rejected)' })
  reject(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectQuoteDto,
  ) {
    return this.quotesService.reject(tenantId, id, dto.reason);
  }

  // ─── PDF & Email ────────────────────────────────────────────────────────────

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Download quote as PDF' })
  async downloadPdf(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const quote = await this.quotesService.findOne(tenantId, id);
    const buffer = await this.quotesService.generatePdf(tenantId, id);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${quote.quoteNumber}.pdf"`,
      'Content-Length': buffer.length,
    });

    return new StreamableFile(buffer);
  }

  @Post(':id/resend-email')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Resend the quote email with PDF attachment' })
  resendEmail(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    void this.quotesService.sendQuoteEmail(tenantId, id);
    return { message: 'Email queued for delivery' };
  }

  // ─── Public prospect view ───────────────────────────────────────────────────

  @Public()
  @Get('public/:token')
  @ApiOperation({
    summary: 'View quote by public token (marks as viewed, no auth required)',
  })
  @ApiParam({ name: 'token', description: 'Quote public access token' })
  viewPublic(@Param('token', ParseUUIDPipe) token: string) {
    return this.quotesService.getPublicView(token);
  }

  @Public()
  @Post('public/:token/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept and e-sign a quote by public token (no auth required)',
  })
  acceptPublic(
    @Param('token', ParseUUIDPipe) token: string,
    @Body() dto: AcceptQuotePublicDto,
    @Req() req: Request,
  ) {
    return this.quotesService.acceptPublic(token, dto.signerName, req.ip);
  }

  @Public()
  @Get('public/:token/pdf')
  @ApiOperation({ summary: 'Download a quote PDF by public token' })
  async downloadPublicPdf(
    @Param('token', ParseUUIDPipe) token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { buffer, quoteNumber } =
      await this.quotesService.generatePublicPdf(token);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${quoteNumber}.pdf"`,
      'Content-Length': buffer.length,
    });
    return new StreamableFile(buffer);
  }
}
