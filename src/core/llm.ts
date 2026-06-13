// LlmClient contract (§5.4). The LLM only ever UNDERSTANDS — it returns a typed
// MissionSpec, an ingredient list, or a feedback extraction (or a ParseFailed).
// It never selects products; the deterministic solver/services do (invariant #2).
import type { FeedbackExtraction, MissionSpec, ParseFailed } from './types';

export interface LlmClient {
  /** Free text → MissionSpec, or ParseFailed when too vague. */
  parseMission(text: string): Promise<MissionSpec | ParseFailed>;
  /** Recipe image bytes (base64 in mock) → ingredient names, or ParseFailed. */
  extractIngredients(image: string): Promise<string[] | ParseFailed>;
  /** Feedback text → typed extraction (no SKU), or ParseFailed. */
  parseFeedback(text: string): Promise<FeedbackExtraction | ParseFailed>;
}
