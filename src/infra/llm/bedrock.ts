// Real Bedrock LLM client for production use
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelCommandInput,
} from '@aws-sdk/client-bedrock-runtime';
import type { LlmClient } from '@/core/llm';
import type { FeedbackExtraction, MissionSpec, ParseFailed } from '@/core/types';

// Prompts imported from prompts/ directory
import missionPrompt from '../../../prompts/mission-parse.md';
import reelPrompt from '../../../prompts/reel-extract.md';
import feedbackPrompt from '../../../prompts/feedback-parse.md';

const REGION = process.env.AWS_REGION || 'ap-south-1';
const MODEL_ID = process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0';
const TIMEOUT_MS = Number(process.env.BEDROCK_TIMEOUT_MS) || 10000;

interface ClaudeRequest {
  anthropic_version: string;
  max_tokens: number;
  temperature?: number;
  messages: Array<{ role: 'user' | 'assistant'; content: string | unknown[] }>;
  system?: string;
}

interface ClaudeResponse {
  id: string;
  type: string;
  role: string;
  content: Array<{ type: string; text: string }>;
  model: string;
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

export class BedrockLlmClient implements LlmClient {
  private client: BedrockRuntimeClient;

  constructor() {
    this.client = new BedrockRuntimeClient({
      region: REGION,
      maxAttempts: 2,
    });
  }

  async parseMission(text: string): Promise<MissionSpec | ParseFailed> {
    const systemPrompt = `You are an intent parser for Sahaj, an Indian quick-commerce shopping assistant.
Parse user messages (Hinglish/English/Hindi) into structured shopping missions.
Output ONLY valid JSON matching the MissionSpec schema. No markdown, no explanation.

Schema:
{
  "occasion": string, // e.g., "movie_night", "breakfast_essentials", "restock"
  "servings": number, // default 1-4 based on context
  "constraints": {
    "budget_inr"?: number,
    "dietary"?: string[], // ["vegetarian", "vegan", "jain", etc.]
    "deadline_min"?: number
  },
  "explicit_items": string[], // user mentioned items
  "exclusions_from_rules": string[],
  "source": "in_app_text"
}

Occasion mapping:
- "movie night", "film dekhne" → "movie_night"
- "breakfast", "nasta" → "breakfast_essentials"
- "party", "celebration" → "house_party"
- "doodh khatam", "milk over" → "restock" with explicit_items: ["milk"]
- "chai time", "tea time" → "tea_time"

Examples:
Input: "movie night for 6 under 800 rupees"
Output: {"occasion":"movie_night","servings":6,"constraints":{"budget_inr":800,"dietary":[]},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

Input: "kal shaam ko 8 logo ke liye party hai budget 1500"
Output: {"occasion":"house_party","servings":8,"constraints":{"budget_inr":1500,"dietary":[]},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

Input: "doodh khatam ho gaya"
Output: {"occasion":"restock","servings":1,"constraints":{"dietary":[]},"explicit_items":["milk"],"exclusions_from_rules":[],"source":"in_app_text"}

Input: "weekend breakfast ke liye saman chahiye 4 logo ke liye jain khana"
Output: {"occasion":"breakfast_essentials","servings":4,"constraints":{"dietary":["jain"]},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}`;

    try {
      const response = await this.invokeClaude(systemPrompt, text, 500);
      const parsed = JSON.parse(response);
      
      // Validate structure
      if (!parsed.occasion || typeof parsed.servings !== 'number') {
        return this.parseFailed('invalid_structure', 'Could you rephrase that?');
      }

      return parsed as MissionSpec;
    } catch (error) {
      console.error('Mission parse error:', error);
      return this.parseFailed(
        'parse_error',
        'What occasion is this for, or what items do you need?'
      );
    }
  }

  async extractIngredients(imageB64: string): Promise<string[] | ParseFailed> {
    const systemPrompt = `Extract ingredients from recipe screenshots/reels.
Output ONLY a JSON array of ingredient names in English.
Include both English and Hinglish terms where applicable.
No quantities, no markdown, just ["ingredient1", "ingredient2", ...]

Examples:
["basmati rice", "chicken", "yogurt", "onions", "tomatoes", "ginger", "garlic", "green chilies", "coriander", "mint", "ghee"]`;

    try {
      // Multimodal message with vision
      const response = await this.invokeClaudeVision(systemPrompt, imageB64, 300);
      const ingredients = JSON.parse(response);

      if (!Array.isArray(ingredients) || ingredients.length === 0) {
        return this.parseFailed('no_ingredients', 'Could not detect ingredients in the image');
      }

      return ingredients as string[];
    } catch (error) {
      console.error('Ingredient extract error:', error);
      return this.parseFailed('extract_error', 'Could you share a clearer recipe image?');
    }
  }

  async parseFeedback(text: string): Promise<FeedbackExtraction | ParseFailed> {
    const systemPrompt = `Parse user feedback about products into structured rules.
Output ONLY valid JSON matching the FeedbackExtraction schema.

Schema:
{
  "rule": "avoid" | "warn",
  "target": {
    "category": string,
    "name_hint": string
  },
  "reason": string,
  "severity": "high" | "medium" | "low"
}

Rules:
- "avoid" = never show again (stale, spoiled, allergy risk)
- "warn" = show with warning banner (poor quality, packaging issues)

Examples:
Input: "this bread was stale never again"
Output: {"rule":"avoid","target":{"category":"bread","name_hint":"bread"},"reason":"Reported as stale","severity":"high"}

Input: "detergent lathers poorly warn me next time"
Output: {"rule":"warn","target":{"category":"detergent","name_hint":"detergent"},"reason":"Lathers poorly","severity":"medium"}

Input: "ye chips bahut teekhe the dobara mat bhejo"
Output: {"rule":"avoid","target":{"category":"snacks","name_hint":"chips"},"reason":"Too spicy","severity":"medium"}`;

    try {
      const response = await this.invokeClaude(systemPrompt, text, 300);
      const parsed = JSON.parse(response);

      if (!parsed.rule || !parsed.target) {
        return this.parseFailed('invalid_feedback', 'Which item and what went wrong?');
      }

      return parsed as FeedbackExtraction;
    } catch (error) {
      console.error('Feedback parse error:', error);
      return this.parseFailed('parse_error', 'Could you specify which item had an issue?');
    }
  }

  private async invokeClaude(system: string, userMessage: string, maxTokens: number): Promise<string> {
    const payload: ClaudeRequest = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: maxTokens,
      temperature: 0.3,
      system,
      messages: [{ role: 'user', content: userMessage }],
    };

    const command: InvokeModelCommandInput = {
      modelId: MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload),
    };

    const response = await this.client.send(new InvokeModelCommand(command));
    const responseBody = JSON.parse(new TextDecoder().decode(response.body)) as ClaudeResponse;

    if (!responseBody.content || responseBody.content.length === 0) {
      throw new Error('Empty response from Bedrock');
    }

    const firstContent = responseBody.content[0];
    if (!firstContent) {
      throw new Error('Empty response from Bedrock');
    }
    return firstContent.text;
  }

  private async invokeClaudeVision(system: string, imageB64: string, maxTokens: number): Promise<string> {
    // Remove data URL prefix if present
    const base64Image = imageB64.replace(/^data:image\/[a-z]+;base64,/, '');

    const payload: ClaudeRequest = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: maxTokens,
      temperature: 0.3,
      system,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: base64Image,
              },
            },
            {
              type: 'text',
              text: 'Extract all ingredients from this recipe image.',
            },
          ],
        },
      ],
    };

    const command: InvokeModelCommandInput = {
      modelId: MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload),
    };

    const response = await this.client.send(new InvokeModelCommand(command));
    const responseBody = JSON.parse(new TextDecoder().decode(response.body)) as ClaudeResponse;

    if (!responseBody.content || responseBody.content.length === 0) {
      throw new Error('Empty vision response from Bedrock');
    }

    const firstVisionContent = responseBody.content[0];
    if (!firstVisionContent) {
      throw new Error('Empty vision response from Bedrock');
    }
    return firstVisionContent.text;
  }

  private parseFailed(reason: string, clarify: string): ParseFailed {
    return { kind: 'parse_failed', reason, clarify };
  }
}
