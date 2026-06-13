// LLM client factory. MOCK_MODE (the default) returns the offline fixtures
// client; the Bedrock client is wired in M8 behind MOCK_MODE=false.
import type { LlmClient } from '@/core/llm';
import { MockLlmClient } from './mock';

let cached: LlmClient | undefined;

export function isMockMode(): boolean {
  return process.env.MOCK_MODE !== 'false';
}

export function getLlmClient(): LlmClient {
  if (!cached) {
    // M8: if (!isMockMode()) cached = new BedrockLlmClient(...);
    cached = new MockLlmClient();
  }
  return cached;
}
