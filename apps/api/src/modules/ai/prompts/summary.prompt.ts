/**
 * Conversation summarization prompt.
 * Used by MemoryService to compress old messages into a concise summary,
 * freeing up context window space while preserving key facts.
 */

export const SUMMARY_PROMPT = `Summarize the following conversation between a sales agent and a prospect.

Create a concise summary (3-5 sentences) that preserves:
- Key facts about the prospect (name, company, role if mentioned)
- Products or services discussed
- Pain points or needs expressed
- Any commitments made (quotes requested, demos scheduled)
- BANT signals gathered (budget, authority, need, timeline)
- Current sentiment and relationship quality

The summary will be used as context for continuing the conversation, so include only information relevant to future interactions.

Conversation to summarize:
{{CONVERSATION}}

Return only the summary text, no preamble or metadata.`;

export function buildSummaryPrompt(conversationText: string): string {
  return SUMMARY_PROMPT.replace('{{CONVERSATION}}', conversationText);
}
