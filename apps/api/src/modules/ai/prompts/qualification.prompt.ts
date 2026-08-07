/**
 * BANT qualification scoring prompt.
 * Used by ScoringService to analyze a conversation and extract BANT signals.
 */

export const QUALIFICATION_PROMPT = `Analyze the following sales conversation and extract BANT qualification signals.

Return a JSON object with this exact structure:
{
  "budget": { "score": 0-25, "evidence": "quote from conversation or null", "confirmed": boolean },
  "authority": { "score": 0-25, "evidence": "quote from conversation or null", "confirmed": boolean },
  "need": { "score": 0-25, "evidence": "quote from conversation or null", "confirmed": boolean },
  "timeline": { "score": 0-25, "evidence": "quote from conversation or null", "confirmed": boolean },
  "engagement": { "score": 0-10, "sentiment": "positive|neutral|negative" },
  "total": 0-110,
  "recommendation": "low|medium|high",
  "summary": "One sentence summary of the prospect's qualification status"
}

Scoring Rubric:
- Budget (0-25): 0=not mentioned, 10=vague interest, 20=budget exists, 25=budget confirmed with amount
- Authority (0-25): 0=unknown, 10=needs approval, 20=influencer, 25=confirmed decision maker
- Need (0-25): 0=browsing, 10=mild interest, 20=clear pain point, 25=urgent need expressed
- Timeline (0-25): 0=no timeline, 10=>6 months, 20=3-6 months, 25=<3 months
- Engagement (0-10): sentiment quality, questions asked, responsiveness
- Recommendation: <30=low, 30-60=medium, >60=high

Conversation to analyze:
{{CONVERSATION}}`;

export function buildQualificationPrompt(conversationText: string): string {
  return QUALIFICATION_PROMPT.replace('{{CONVERSATION}}', conversationText);
}
