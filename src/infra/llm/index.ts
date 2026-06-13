// LLM client factory. MOCK_MODE (the default) returns the offline fixtures
// client; real LLM selected by LLM_PROVIDER env var.
import type { LlmClient } from '@/core/llm';
import { MockLlmClient } from './mock';
import { BedrockLlmClient } from './bedrock';
import { GroqLlmClient } from './groq';

let cached: LlmClient | undefined;

export function isMockMode(): boolean {
  return process.env.MOCK_MODE !== 'false';
}

export function getLlmClient(): LlmClient {
  if (!cached) {
    if (!isMockMode()) {
      const provider = process.env.LLM_PROVIDER || 'groq';
      
      if (provider === 'groq') {
        console.log('[LLM] Using Groq client');
        cached = new GroqLlmClient();
      } else if (provider === 'bedrock') {
        console.log('[LLM] Using Bedrock client');
        cached = new BedrockLlmClient();
      } else {
        console.log('[LLM] Unknown provider, falling back to mock');
        cached = new MockLlmClient();
      }
    } else {
      console.log('[LLM] Using mock client');
      cached = new MockLlmClient();
    }
  }
  return cached;
}
