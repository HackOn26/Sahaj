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
    if (t.includes('doodh khatam') || t.includes('doodh khatm')) {
      return {
        occasion: 'restock',
        constraints: { dietary: [] },
        explicit_items: ['milk'],
        exclusions_from_rules: [],
        source: 'in_app_text',
      };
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
