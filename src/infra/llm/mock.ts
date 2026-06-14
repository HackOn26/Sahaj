// MockLlmClient — canned fixtures for the demo phrases (§5.4). Deterministic
// and offline: tests never hit a network. The real Bedrock client (M8) uses the
// prompts in prompts/ with the same contract.
import type { LlmClient } from '@/core/llm';
import type { FeedbackExtraction, MissionSpec, ParseFailed } from '@/core/types';
import biryani from '../../../data/fixtures/biryani-ingredients.json';

function norm(s: string): string {
  return s.toLowerCase().replace(/[₹]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseFailed(reason: string, clarify: string): ParseFailed {
  return { kind: 'parse_failed', reason, clarify };
}

function firstNumberAfter(text: string, word: string): number | undefined {
  const re = new RegExp(`${word}\\s*(?:rs\\.?|inr)?\\s*(\\d+)`);
  const m = text.match(re);
  return m && m[1] ? Number(m[1]) : undefined;
}

function extractQuantity(text: string): number {
  // Look for numbers followed by packet/packets/pcs/pieces etc
  const qtyMatch = text.match(/(\d+)\s*(?:packet|packets|pcs|pieces|units|kg|packs?)/i);
  if (qtyMatch && qtyMatch[1]) return Number(qtyMatch[1]);
  
  // Look for standalone numbers at the start
  const numMatch = text.match(/^(\d+)\s/);
  if (numMatch && numMatch[1]) return Number(numMatch[1]);
  
  // Look for number anywhere in text
  const anyNum = text.match(/\b(\d+)\b/);
  if (anyNum && anyNum[1]) {
    const num = Number(anyNum[1]);
    // Only use if it's a reasonable quantity (not a year or large number)
    if (num > 0 && num <= 20) return num;
  }
  
  return 1; // Default to 1
}

export class MockLlmClient implements LlmClient {
  async parseMission(text: string): Promise<MissionSpec | ParseFailed> {
    const t = norm(text);

    if (t.includes('movie night')) {
      const servings = firstNumberAfter(t, 'for') ?? 6;
      const budget = firstNumberAfter(t, 'under');
      const constraints: MissionSpec['constraints'] = { dietary: [] };
      if (budget !== undefined) constraints.budget_inr = budget;
      return {
        occasion: 'movie_night',
        servings,
        constraints,
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    if (t.includes('breakfast')) {
      const servings = t.includes('week') || t.includes('hafte')
        ? 7
        : firstNumberAfter(t, 'for') ?? 3;
      return {
        occasion: 'breakfast_essentials',
        servings,
        constraints: { dietary: [] },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    // Hinglish: "doodh khatam" / "doodh khatam ho gaya" -> restock milk.
    if (t.includes('doodh khatam') || t.includes('doodh khatm') || t.includes('milk')) {
      return {
        occasion: 'restock',
        servings: extractQuantity(t),
        constraints: { dietary: [] },
        explicit_items: ['milk'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    // Common Hindi/English requests
    if (t.includes('atta') || t.includes('flour')) {
      return {
        occasion: 'restock',
        servings: extractQuantity(t),
        constraints: { dietary: [] },
        explicit_items: ['atta'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    if (t.includes('bread') || t.includes('pav')) {
      return {
        occasion: 'restock',
        servings: extractQuantity(t),
        constraints: { dietary: [] },
        explicit_items: ['bread'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    if (t.includes('chips') || t.includes('namkeen')) {
      return {
        occasion: 'restock',
        servings: extractQuantity(t),
        constraints: { dietary: [] },
        explicit_items: ['chips'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    if (t.includes('rice') || t.includes('chawal')) {
      return {
        occasion: 'restock',
        servings: extractQuantity(t),
        constraints: { dietary: [] },
        explicit_items: ['rice'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    // Generic "add X" or "X chahiye" patterns
    if (t.includes('add ')) {
      const after = t.split('add ')[1];
      if (after) {
        const item = after.split(/\s+/)[0];
        if (item) {
          return {
            occasion: 'restock',
            servings: extractQuantity(t),
            constraints: { dietary: [] },
            explicit_items: [item],
            exclusions_from_rules: [],
            source: 'in_app_text',
          };
        }
      }
    }

    if (t.includes('chahiye') || t.includes('lelo') || t.includes('lena')) {
      // Extract word before "chahiye"
      const words = t.split(/\s+/);
      const idx = words.findIndex(w => w.includes('chahiye') || w.includes('lelo') || w.includes('lena'));
      if (idx > 0) {
        const item = words[idx - 1];
        if (item) {
          return {
            occasion: 'restock',
            servings: extractQuantity(t),
            constraints: { dietary: [] },
            explicit_items: [item],
            exclusions_from_rules: [],
            source: 'in_app_text',
          };
        }
      }
    }

    // Remove/clear patterns
    if (t.includes('remove all') || t.includes('clear') || t.includes('khali karo')) {
      return {
        occasion: 'restock',
        servings: -1, // Special flag for clear
        constraints: { dietary: [] },
        explicit_items: [],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
    }

    // Remove specific item with optional quantity
    if (t.includes('remove') || t.includes('delete') || t.includes('hatao')) {
      // Extract item after "remove"
      let item = '';
      if (t.includes('remove')) {
        const after = t.split('remove')[1]?.trim();
        const words = after?.split(/\s+/) || [];
        // Skip quantity words like "one", "two", numbers
        item = words.find(w => !['one', 'two', 'three', 'four', 'five', '1', '2', '3', '4', '5'].includes(w)) || '';
      } else if (t.includes('hatao')) {
        const before = t.split('hatao')[0]?.trim();
        const words = before?.split(/\s+/) || [];
        item = words[words.length - 1] || '';
      }
      
      if (item) {
        const qty = extractQuantity(t);
        return {
          occasion: 'restock',
          servings: qty === 1 ? 0 : -2, // 0 = remove all of item, -2 = remove quantity
          constraints: { dietary: [] },
          explicit_items: qty === 1 ? [] : [item],
          exclusions_from_rules: [item],
          source: 'in_app_text',
        };
      }
    }

    return parseFailed(
      'could not map message to a mission',
      'What occasion is this for, or what would you like to add?',
    );
  }

  async extractIngredients(image: string): Promise<string[] | ParseFailed> {
    if (!image || image.trim().length === 0) {
      return parseFailed('no recipe detected', 'Could you share a clearer photo of the recipe?');
    }
    // Single seeded demo reel: always the veg biryani ingredient list.
    return [...biryani.ingredients];
  }

  async parseFeedback(text: string): Promise<FeedbackExtraction | ParseFailed> {
    const t = norm(text);

    if (t.includes('bread') && (t.includes('stale') || t.includes('never again'))) {
      return {
        rule: 'avoid',
        target: { category: 'bread', name_hint: 'bread' },
        reason: 'You reported this bread was stale.',
        severity: 'high',
      };
    }

    // Hinglish warn example: "...detergent ... warn karna agli baar".
    if (t.includes('detergent') && t.includes('warn')) {
      return {
        rule: 'warn',
        target: { category: 'detergent', name_hint: 'detergent' },
        reason: 'You said this detergent lathers poorly.',
        severity: 'medium',
      };
    }

    return parseFailed('no actionable feedback', 'Which item, and what went wrong?');
  }
}
