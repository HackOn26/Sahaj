// Groq LLM client - Fast inference with Llama models
import Groq from 'groq-sdk';
import type { LlmClient } from '@/core/llm';
import type { FeedbackExtraction, MissionSpec, ParseFailed } from '@/core/types';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_FALLBACK_KEY = process.env.GROQ_FALLBACK_API_KEY || '';
const MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

export class GroqLlmClient implements LlmClient {
  private client: Groq;
  private fallbackClient: Groq | null = null;

  constructor() {
    if (!GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY environment variable is required');
    }
    this.client = new Groq({ apiKey: GROQ_API_KEY });
    if (GROQ_FALLBACK_KEY) {
      this.fallbackClient = new Groq({ apiKey: GROQ_FALLBACK_KEY });
    }
  }

  private async callWithFallback<T>(
    fn: (client: Groq) => Promise<T>
  ): Promise<T> {
    try {
      return await fn(this.client);
    } catch (error) {
      if (this.fallbackClient) {
        console.warn('Primary Groq key failed, trying fallback...');
        return await fn(this.fallbackClient);
      }
      throw error;
    }
  }

  async parseMission(text: string): Promise<MissionSpec | ParseFailed> {
    // DETECT NEGATIVE/REPLACEMENT COMMANDS FIRST
    
    // Check for "remove all" or "clear basket"
    const removeAllPatterns = [
      /remove\s+all/i,
      /clear\s+(basket|cart|all)/i,
      /delete\s+all/i,
      /empty\s+(basket|cart)/i,
    ];
    
    const isRemoveAll = removeAllPatterns.some(pattern => pattern.test(text));
    
    if (isRemoveAll) {
      // Check if there's an "and add X" clause
      const addMatch = text.match(/(?:and|then)?\s+add\s+(.+)/i);
      
      return {
        occasion: 'restock',
        servings: -1,  // Signal: clear entire basket
        constraints: { dietary: [] },
        explicit_items: addMatch && addMatch[1] ? [addMatch[1].trim()] : [],
        exclusions_from_rules: ['__ALL__'],
        source: 'whatsapp' as const,
      };
    }
    
    // Check for replacement patterns "remove X and add Y"
    const replaceMatch = text.match(/remove\s+(?:the\s+)?(?:existing\s+)?(.+?)\s+and\s+add\s+(.+)/i);
    if (replaceMatch) {
      return {
        occasion: 'restock',
        servings: -2,  // Signal: replace specific item
        constraints: { dietary: [] },
        explicit_items: replaceMatch[2] ? [replaceMatch[2].trim()] : [],
        exclusions_from_rules: replaceMatch[1] ? [replaceMatch[1].trim()] : [],
        source: 'whatsapp' as const,
      };
    }
    
    // Regular negative command patterns
    const negativePatterns = [
      /don'?t\s+(add|want|need|get)/i,
      /no\s+(need|thanks)/i,
      /remove\s+/i,
      /cancel\s+/i,
      /delete\s+/i,
      /nahi\s+chahiye/i,
      /mat\s+(lao|bhejo)/i,
      /nahi\s+lena/i
    ];

    const isNegativeCommand = negativePatterns.some(pattern => pattern.test(text));
    
    if (isNegativeCommand) {
      // Extract what item to exclude/remove
      const itemMatches = text.match(/(?:don't|remove|cancel|delete|nahi|mat)\s+(?:add\s+)?(\w+)/i);
      const item = itemMatches ? itemMatches[1] : '';
      
      return {
        occasion: 'restock',
        servings: 0,  // Signal: this is a removal, not addition
        constraints: {
          dietary: [],
        },
        explicit_items: [],
        exclusions_from_rules: item ? [item] : [],
        source: 'whatsapp' as const,
      };
    }

    const systemPrompt = `You are an intent parser for Indian quick-commerce shopping. Parse Hinglish/English/Hindi messages into structured JSON.

OUTPUT ONLY VALID JSON - NO MARKDOWN, NO EXPLANATION:
{"occasion":"movie_night","servings":6,"constraints":{"budget_inr":800,"dietary":[]},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

KNOWN OCCASIONS:
- movie_night: watching movies, netflix, entertainment at home, **move night** (typo)
- breakfast_essentials: morning food, nasta, breakfast items
- house_party: party at home, friends gathering, celebration
- fever_care: sick person, illness, medicine needs
- exam_week: studying, late night study, exam prep
- guest_dinner: cooking for guests, dinner party, formal meal
- birthday_celebration: birthday party, janamdin, cake celebration
- restock: running out of items, need to refill, single items

INTELLIGENT MAPPING:
- Office meeting → house_party (snacks, beverages for group)
- Marriage/Wedding/Shaadi → house_party (large celebration with snacks, sweets, drinks)
- College function → house_party (snacks and beverages for crowd)
- Hungry/bhook → restock with explicit_items
- Festival (Diwali/Holi/Eid) → house_party (sweets, snacks, celebration items)
- Picnic → house_party (portable snacks, drinks)
- Long drive → movie_night (snacks, drinks for travel)
- Tea time/chai → restock with ["tea", "biscuits", "snacks"]
- **move night/moive night/movi night** → movie_night (handle typos)

EXAMPLES:
"office meeting tomorrow for 15 people" → {"occasion":"house_party","servings":15,"constraints":{},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

"move night for 10 in 10000" → {"occasion":"movie_night","servings":10,"constraints":{"budget_inr":10000},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

"shaadi ki shopping karna hai" → {"occasion":"house_party","servings":50,"constraints":{"budget_inr":5000},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

"i am very hungry" → {"occasion":"restock","servings":1,"constraints":{},"explicit_items":["snacks","biscuits","namkeen"],"exclusions_from_rules":[],"source":"in_app_text"}

"diwali ke liye shopping" → {"occasion":"house_party","servings":10,"constraints":{},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

"movie night for 6 under 800" → {"occasion":"movie_night","servings":6,"constraints":{"budget_inr":800},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

"doodh khatam ho gaya" → {"occasion":"restock","servings":1,"constraints":{},"explicit_items":["milk"],"exclusions_from_rules":[],"source":"in_app_text"}

"birthday party for 20 people budget 3000" → {"occasion":"birthday_celebration","servings":20,"constraints":{"budget_inr":3000},"explicit_items":[],"exclusions_from_rules":[],"source":"in_app_text"}

RULES:
- Map similar occasions to closest match
- Use house_party for any large gathering/celebration
- Use restock only for single-item needs or "hungry" type requests
- Extract explicit_items when user mentions specific products
- Infer servings from context (meeting=10-20, party=20-50, personal=1-2)
- Always extract budget if mentioned
- **Infer reasonable budget if not mentioned:**
  * Personal/hungry: ₹100-200
  * Breakfast/small meal: ₹200-500
  * Movie night/casual: ₹400-800
  * Birthday party: ₹2000-5000 (depends on servings)
  * Office meeting: ₹1500-3000
  * Wedding/Shaadi: ₹5000-10000 (₹100-150 per person minimum)
  * Large party (20+ people): ₹3000-8000`;

    try {
      // Add 30s timeout for Groq API
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Groq API timeout after 30s')), 30000);
      });
      
      const apiPromise = this.callWithFallback(async (client) => {
        return await client.chat.completions.create({
          model: MODEL,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: text },
          ],
          temperature: 0.3,
          max_tokens: 500,
        });
      });

      const response = await Promise.race([apiPromise, timeoutPromise]);

      const content = response.choices[0]?.message?.content || '';
      const cleanJson = content.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (!parsed.occasion || typeof parsed.servings !== 'number') {
        return this.parseFailed('invalid_structure', 'Could you rephrase that?');
      }

      // Ensure constraints.dietary is always an array
      if (!parsed.constraints) {
        parsed.constraints = {};
      }
      if (!Array.isArray(parsed.constraints.dietary)) {
        parsed.constraints.dietary = [];
      }

      return parsed as MissionSpec;
    } catch (error) {
      console.error('Mission parse error:', error);
      return this.parseFailed('parse_error', 'What items do you need?');
    }
  }

  async extractIngredients(_imageB64: string): Promise<string[] | ParseFailed> {
    // Groq doesn't have vision models yet, use text-based fallback
    console.warn('Groq vision not available, using mock ingredient extraction');
    
    // For hackathon: return common ingredients or enhance with OCR preprocessing
    return this.parseFailed(
      'vision_not_supported',
      'Screenshot feature requires vision model - use text input instead'
    );
  }

  async parseFeedback(text: string): Promise<FeedbackExtraction | ParseFailed> {
    const systemPrompt = `Parse user feedback about products into structured rules.
OUTPUT ONLY VALID JSON - NO MARKDOWN:
{"rule":"avoid","target":{"category":"bread","name_hint":"bread"},"reason":"Reported as stale","severity":"high"}

RULES:
- "avoid" = never show again (stale, spoiled, allergy risk)
- "warn" = show with warning (poor quality, packaging issues)

SEVERITY: "high", "medium", "low"

EXAMPLES:
"this bread was stale never again" → {"rule":"avoid","target":{"category":"bread","name_hint":"bread"},"reason":"Reported as stale","severity":"high"}

"detergent lathers poorly warn me" → {"rule":"warn","target":{"category":"detergent","name_hint":"detergent"},"reason":"Lathers poorly","severity":"medium"}

"ye chips bahut teekhe the dobara mat bhejo" → {"rule":"avoid","target":{"category":"snacks","name_hint":"chips"},"reason":"Too spicy","severity":"medium"}`;

    try {
      const response = await this.callWithFallback(async (client) => {
        return await client.chat.completions.create({
          model: MODEL,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: text },
          ],
          temperature: 0.3,
          max_tokens: 300,
        });
      });

      const content = response.choices[0]?.message?.content || '';
      const cleanJson = content.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (!parsed.rule || !parsed.target) {
        return this.parseFailed('invalid_feedback', 'Which item had an issue?');
      }

      return parsed as FeedbackExtraction;
    } catch (error) {
      console.error('Feedback parse error:', error);
      return this.parseFailed('parse_error', 'Could you specify which item?');
    }
  }

  private parseFailed(reason: string, clarify: string): ParseFailed {
    return { kind: 'parse_failed', reason, clarify };
  }
}
