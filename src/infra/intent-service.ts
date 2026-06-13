// Intent → DraftBasket. Runs the LLM parse (mock fixtures), builds a typed
// MissionSpec (the LLM/solver firewall), solves deterministically, and persists
// the draft. Returns ParseFailed unchanged for the route to surface as a clarify
// chip. The LLM never selects products (invariant #2).
import type { LlmClient } from '@/core/llm';
import type { Repositories } from '@/core/repos';
import {
  type DraftBasket,
  type Diet,
  type IntentSource,
  type MissionSpec,
  type ParseFailed,
  isParseFailed,
} from '@/core/types';
import { HttpError } from './http';
import { solveMission, type SolveOptions } from './solver-service';

export interface IntentRequest {
  text?: string;
  image_b64?: string;
  source: IntentSource;
  servings?: number;
}

function mergeDietary(missionDietary: Diet[], householdDiet: Diet[]): Diet[] {
  return [...new Set<Diet>([...householdDiet, ...missionDietary])];
}

const SOURCE_TAGS: Partial<Record<IntentSource, string>> = {
  screenshot: 'from your reel',
  whatsapp: 'from Ghar group',
};

export async function handleIntent(
  repos: Repositories,
  llm: LlmClient,
  householdId: string,
  req: IntentRequest,
  now: Date,
): Promise<DraftBasket | ParseFailed> {
  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  let mission: MissionSpec;
  const options: SolveOptions = {};

  if (req.image_b64 !== undefined) {
    const ingredients = await llm.extractIngredients(req.image_b64);
    if (isParseFailed(ingredients)) return ingredients;
    mission = {
      occasion: 'recipe_dynamic',
      constraints: { dietary: profile.diet },
      explicit_items: ingredients,
      exclusions_from_rules: [],
      source: req.source,
    };
    if (req.servings !== undefined) mission.servings = req.servings;
    const tag = SOURCE_TAGS[req.source];
    if (tag) options.sourceTag = tag;
  } else if (req.text !== undefined && req.text.trim().length > 0) {
    const parsed = await llm.parseMission(req.text);
    if (isParseFailed(parsed)) return parsed;
    mission = {
      ...parsed,
      source: req.source,
      constraints: { ...parsed.constraints, dietary: mergeDietary(parsed.constraints.dietary, profile.diet) },
    };
    if (req.servings !== undefined) mission.servings = req.servings;
    const tag = SOURCE_TAGS[req.source];
    if (tag) options.sourceTag = tag;
  } else {
    return { kind: 'parse_failed', reason: 'empty intent', clarify: 'Type a message or share a recipe photo.' };
  }

  const draft = await solveMission(repos, householdId, mission, now, options);
  await repos.drafts.put(draft);
  return draft;
}
