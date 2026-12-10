/**
 * PromptService — assembles the complete system prompt for the sales agent.
 *
 * Combines:
 *  - Sales agent base template
 *  - RAG context (KB chunks retrieved by RetrievalService)
 *  - Product catalog snippet (if relevant)
 *  - Tenant-specific rules (from tenant settings or defaults)
 */
import { Injectable, Logger } from '@nestjs/common';
import {
  buildSalesAgentPrompt,
  NO_KNOWLEDGE_TEXT,
} from '../prompts/sales-agent.prompt';
import { buildSummaryPrompt } from '../prompts/summary.prompt';
import { buildQualificationPrompt } from '../prompts/qualification.prompt';
import { RetrievalResult } from '../../knowledge-base/services/retrieval.service';
import { ChatMessage } from '../providers/ai-provider.interface';
import { ToolDefinition } from '../providers/ai-provider.interface';

export interface BuildPromptParams {
  tenantName: string;
  agentName?: string;
  ragChunks: RetrievalResult[];
  tenantRules?: string;
  currentDate?: string;
  toolMode?: 'native' | 'planner';
}

@Injectable()
export class PromptService {
  private readonly logger = new Logger(PromptService.name);

  /**
   * Build the complete sales agent system prompt.
   * Formats RAG chunks as a numbered citation list for source attribution.
   */
  build(params: BuildPromptParams): string {
    let knowledgeBaseContext = NO_KNOWLEDGE_TEXT;

    if (params.ragChunks.length > 0) {
      knowledgeBaseContext = params.ragChunks
        .map(
          (chunk, idx) =>
            `[${idx + 1}] Source: ${chunk.documentName} (relevance: ${(chunk.similarity * 100).toFixed(0)}%)\n${chunk.content}`,
        )
        .join('\n\n---\n\n');

      this.logger.debug(
        `Injecting ${params.ragChunks.length} RAG chunks into prompt ` +
          `(${params.ragChunks.map((c) => c.documentName).join(', ')})`,
      );
    }

    return buildSalesAgentPrompt({
      tenantName: params.tenantName,
      agentName: params.agentName ?? 'Selligent AI',
      knowledgeBaseContext,
      tenantRules: params.tenantRules,
      currentDate: params.currentDate,
      toolMode: params.toolMode,
    });
  }

  /**
   * Build the conversation summarization prompt.
   * Formats messages as a readable transcript.
   */
  buildSummaryPrompt(messages: ChatMessage[]): string {
    const transcript = messages
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n\n');
    return buildSummaryPrompt(transcript);
  }

  /**
   * Build the BANT qualification analysis prompt.
   */
  buildQualificationPrompt(messages: ChatMessage[]): string {
    const transcript = messages
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n\n');
    return buildQualificationPrompt(transcript);
  }

  /**
   * Format tool definitions for inclusion in the prompt (for providers without
   * native tool support — e.g. used in the prompt text as a fallback).
   */
  formatToolsForPrompt(tools: ToolDefinition[]): string {
    return tools
      .map(
        (t) =>
          `Tool: ${t.name}\nDescription: ${t.description}\nParameters: ${JSON.stringify(t.parameters, null, 2)}`,
      )
      .join('\n\n');
  }
}
