/**
 * AI Provider Interface — the abstraction layer that decouples business logic
 * from any specific AI vendor (OpenAI, Claude, Gemini, etc.).
 *
 * All concrete providers implement AiProvider. The ModelRouterService selects
 * and falls back between providers transparently.
 */
import { ZodSchema } from 'zod';

// ─── Message Types ────────────────────────────────────────────────────────────

export type MessageRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  role: MessageRole;
  content: string;
  /** Optional name for user messages (e.g. prospect display name) */
  name?: string;
}

// ─── Tool Definitions ─────────────────────────────────────────────────────────

export interface ToolParameterProperty {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: string[];
  items?: ToolParameterProperty;
  properties?: Record<string, ToolParameterProperty>;
  required?: string[];
  minimum?: number;
  maximum?: number;
}

export interface ToolParameters {
  type: 'object';
  properties: Record<string, ToolParameterProperty>;
  required?: string[];
}

export interface ToolDefinition {
  /** Tool name — must be snake_case, no spaces */
  name: string;
  /** Description shown to the LLM explaining when to use this tool */
  description: string;
  /** JSON Schema for the tool's input parameters */
  parameters: ToolParameters;
}

// ─── Generation Parameters ────────────────────────────────────────────────────

export interface GenerateParams {
  /** The specific model to use (e.g. 'gpt-4o', 'claude-sonnet-4-5') */
  model: string;
  /** System prompt instructing the AI's role and behavior */
  systemPrompt: string;
  /** Conversation history (system message excluded — handled separately) */
  messages: ChatMessage[];
  /** Optional tool definitions the AI can call */
  tools?: ToolDefinition[];
  /** Sampling temperature (0 = deterministic, 1 = creative). Default: 0.7 */
  temperature?: number;
  /** Maximum tokens in the response. Default: 2048 */
  maxTokens?: number;
  /** 'text' for normal responses, 'json' to force structured JSON output */
  responseFormat?: 'text' | 'json';
}

// ─── Tool Call (returned in streaming response) ───────────────────────────────

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

// ─── Streaming Chunk (union type yielded by generateResponse) ─────────────────

export type StreamChunk =
  | { type: 'text'; content: string }
  | { type: 'tool_call'; toolCall: ToolCall }
  /** Emitted by AiService after running a tool (not by providers) */
  | { type: 'tool_result'; name: string; success: boolean; data: unknown }
  | {
      type: 'done';
      usage?: { promptTokens: number; completionTokens: number };
    };

// ─── Provider Interface ───────────────────────────────────────────────────────

export interface AiProvider {
  /** Human-readable provider name (e.g. 'OpenAI', 'Claude') */
  readonly name: string;
  /** All model identifiers supported by this provider */
  readonly models: string[];

  /**
   * Stream a chat completion response.
   * Yields StreamChunk objects: text fragments, tool calls, or a final 'done'.
   */
  generateResponse(params: GenerateParams): AsyncGenerator<StreamChunk>;

  /**
   * Generate a structured JSON response validated against a Zod schema.
   * Uses JSON mode where supported; falls back to prompt-based extraction.
   */
  generateJson<T>(params: GenerateParams, schema: ZodSchema<T>): Promise<T>;

  /**
   * Generate a vector embedding for the given text.
   * Returns a 1536-dimensional float array.
   */
  generateEmbedding(text: string): Promise<number[]>;

  /**
   * Estimate the number of tokens in the given text.
   * Used for context window management and cost tracking.
   */
  countTokens(text: string): number;

  /**
   * Check whether this provider is currently available.
   * Returns false if API key is missing or circuit breaker is open.
   */
  isAvailable(): Promise<boolean>;
}

// ─── Task Types (for model routing) ──────────────────────────────────────────

export enum TaskType {
  /** Simple factual Q&A — use fast, cheap model */
  SIMPLE_QA = 'simple_qa',
  /** Complex multi-turn sales conversation — use powerful model */
  COMPLEX_CONVERSATION = 'complex_conversation',
  /** Structured data extraction requiring JSON mode */
  STRUCTURED_OUTPUT = 'structured_output',
  /** Embedding generation — always OpenAI */
  EMBEDDING = 'embedding',
  /** Conversation summarization */
  SUMMARIZATION = 'summarization',
  /** BANT qualification scoring */
  QUALIFICATION = 'qualification',
}

export enum ProviderName {
  OPENAI = 'openai',
  CLAUDE = 'claude',
  GEMINI = 'gemini',
  MISTRAL = 'mistral',
  DEEPSEEK = 'deepseek',
}

// ─── Injection Tokens ─────────────────────────────────────────────────────────

export const OPENAI_PROVIDER = 'OPENAI_PROVIDER';
export const CLAUDE_PROVIDER = 'CLAUDE_PROVIDER';
export const GEMINI_PROVIDER = 'GEMINI_PROVIDER';
export const MISTRAL_PROVIDER = 'MISTRAL_PROVIDER';
export const DEEPSEEK_PROVIDER = 'DEEPSEEK_PROVIDER';
