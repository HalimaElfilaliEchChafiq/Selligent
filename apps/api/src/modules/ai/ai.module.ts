/**
 * AiModule — wires together the complete multi-model AI system.
 *
 * Provider injection pattern:
 *  Providers are registered with custom injection tokens (OPENAI_PROVIDER,
 *  CLAUDE_PROVIDER, etc.) so that ModelRouterService can inject them by name
 *  without tight coupling to concrete classes.
 *
 * Exports:
 *  - AiService: used by ConversationsModule for SSE/WebSocket message handling
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { KnowledgeBaseModule } from '../knowledge-base/knowledge-base.module';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Message } from '../conversations/entities/message.entity';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Product } from '../products/entities/product.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { ProductsModule } from '../products/products.module';
import { QuotesModule } from '../quotes/quotes.module';
import { CalendarModule } from '../calendar/calendar.module';

import {
  OPENAI_PROVIDER,
  CLAUDE_PROVIDER,
  GEMINI_PROVIDER,
  MISTRAL_PROVIDER,
  DEEPSEEK_PROVIDER,
} from './providers/ai-provider.interface';
import { OpenAiProvider } from './providers/openai.provider';
import { ClaudeProvider } from './providers/claude.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { MistralProvider } from './providers/mistral.provider';
import { DeepSeekProvider } from './providers/deepseek.provider';

import { ModelRouterService } from './services/model-router.service';
import { PromptService } from './services/prompt.service';
import { MemoryService } from './services/memory.service';
import { ModerationService } from './services/moderation.service';
import { ScoringService } from './services/scoring.service';
import { ToolExecutorService } from './services/tool-executor.service';

import { AiService } from './ai.service';

import { EventsModule } from '../../events/events.module';
@Module({
  imports: [
    // Entity repositories
    TypeOrmModule.forFeature([
      Conversation,
      Message,
      Prospect,
      Product,
      Tenant,
    ]),

    // RAG retrieval — exports RetrievalService and EmbeddingService
    KnowledgeBaseModule,

    // Domain events (handoff notifications)
    EventsModule,

    // Real business services behind the agent tools
    ProductsModule,
    QuotesModule,
    CalendarModule,
  ],
  providers: [
    // ── Providers (registered with injection tokens) ──────────────────────
    { provide: OPENAI_PROVIDER, useClass: OpenAiProvider },
    { provide: CLAUDE_PROVIDER, useClass: ClaudeProvider },
    { provide: GEMINI_PROVIDER, useClass: GeminiProvider },
    { provide: MISTRAL_PROVIDER, useClass: MistralProvider },
    { provide: DEEPSEEK_PROVIDER, useClass: DeepSeekProvider },

    // ── Services ─────────────────────────────────────────────────────────
    ModelRouterService,
    PromptService,
    MemoryService,
    ModerationService,
    ScoringService,
    ToolExecutorService,

    // ── Main orchestration ────────────────────────────────────────────────
    AiService,
  ],
  exports: [AiService, ModelRouterService],
})
export class AiModule {}
