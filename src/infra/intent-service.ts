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
import { priceLookup } from './basket-service';
import { recomputeAggregates } from '@/core/basket';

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
  opts?: { userId?: string },
): Promise<DraftBasket | ParseFailed> {
  const profile = await repos.households.get(householdId);
  if (!profile) throw new HttpError(404, 'household not found');

  let mission: MissionSpec;
  const options: SolveOptions = {};
  if (opts?.userId) options.userId = opts.userId;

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
    
    // Handle "remove all" command (servings=-1)
    if (parsed.servings === -1) {
      const draft = await repos.drafts.get(householdId);
      if (!draft || draft.lines.length === 0) {
        // If basket is empty but user wants to add something
        if (parsed.explicit_items.length > 0) {
          // Fall through to normal add flow
          parsed.servings = 1;
        } else {
          return { 
            kind: 'parse_failed', 
            reason: 'no_basket', 
            clarify: 'Basket is already empty.' 
          };
        }
      } else {
        // Clear basket
        const priceOf = await priceLookup(repos);
        const emptyDraft: DraftBasket = {
          ...draft,
          lines: [],
          ...recomputeAggregates({ ...draft, lines: [] }, priceOf)
        };
        
        // If user wants to add something after clearing
        if (parsed.explicit_items.length > 0) {
          await repos.drafts.put(emptyDraft);
          // Now add the new item
          parsed.servings = 1;
          parsed.exclusions_from_rules = [];
          // Fall through to normal flow
        } else {
          await repos.drafts.put(emptyDraft);
          return emptyDraft;
        }
      }
    }
    
    // Handle "remove X and add Y" OR "remove N X" command (servings=-2)
    if (parsed.servings === -2) {
      const draft = await repos.drafts.get(householdId);
      if (!draft) {
        return { 
          kind: 'parse_failed', 
          reason: 'no_basket', 
          clarify: 'No items in basket.' 
        };
      }
      
      const firstExclusion = parsed.exclusions_from_rules[0];
      const exclusionPattern = firstExclusion ? firstExclusion.toLowerCase() : '';
      const products = await repos.catalog.listAll();
      const productMap = new Map(products.map(p => [p.product_id, p]));
      
      // If explicit_items has content, this is quantity reduction
      if (parsed.explicit_items.length > 0) {
        const qtyToRemove = 1; // Default to removing 1
        const updatedLines = draft.lines.map(line => {
          const product = productMap.get(line.product_id);
          if (!product) return line;
          
          const matches = product.name.toLowerCase().includes(exclusionPattern) ||
                         product.category.toLowerCase().includes(exclusionPattern);
          
          if (matches) {
            const newQty = Math.max(0, line.qty - qtyToRemove);
            return newQty > 0 ? { ...line, qty: newQty } : null;
          }
          return line;
        }).filter((line): line is typeof draft.lines[0] => line !== null);
        
        const priceOf = await priceLookup(repos);
        const updatedDraft: DraftBasket = {
          ...draft,
          lines: updatedLines,
          ...recomputeAggregates({ ...draft, lines: updatedLines }, priceOf)
        };
        await repos.drafts.put(updatedDraft);
        return updatedDraft;
      }
      
      // Otherwise, it's remove and add new
      const filteredLines = draft.lines.filter(line => {
        const product = productMap.get(line.product_id);
        if (!product) return true;
        
        const matches = product.name.toLowerCase().includes(exclusionPattern) ||
                       product.category.toLowerCase().includes(exclusionPattern);
        return !matches;
      });
      
      const priceOf = await priceLookup(repos);
      const updatedDraft: DraftBasket = {
        ...draft,
        lines: filteredLines,
        ...recomputeAggregates({ ...draft, lines: filteredLines }, priceOf)
      };
      await repos.drafts.put(updatedDraft);
      
      // Now add the new item
      parsed.servings = 1;
      parsed.exclusions_from_rules = [];
      parsed.occasion = 'restock';
      // Fall through to normal flow
    }
    
    // Handle regular negative commands (servings=0)
    if (parsed.servings === 0 && parsed.exclusions_from_rules.length > 0) {
      const draft = await repos.drafts.get(householdId);
      if (!draft) {
        return { 
          kind: 'parse_failed', 
          reason: 'no_basket', 
          clarify: 'No items in basket to remove.' 
        };
      }
      
      // Remove items matching exclusion patterns
      const firstExclusionItem = parsed.exclusions_from_rules[0];
      const exclusionPattern = firstExclusionItem ? firstExclusionItem.toLowerCase() : '';
      const products = await repos.catalog.listAll();
      const productMap = new Map(products.map(p => [p.product_id, p]));
      
      const filteredLines = draft.lines.filter(line => {
        const product = productMap.get(line.product_id);
        if (!product) return true;
        
        // Check if product name or category matches exclusion
        const matches = product.name.toLowerCase().includes(exclusionPattern) ||
                       product.category.toLowerCase().includes(exclusionPattern);
        return !matches; // Keep lines that DON'T match exclusion
      });
      
      if (filteredLines.length === draft.lines.length) {
        return {
          kind: 'parse_failed',
          reason: 'item_not_found',
          clarify: `No ${exclusionPattern} found in basket.`
        };
      }
      
      const priceOf = await priceLookup(repos);
      const updatedDraft: DraftBasket = {
        ...draft,
        lines: filteredLines,
        ...recomputeAggregates({ ...draft, lines: filteredLines }, priceOf)
      };
      
      await repos.drafts.put(updatedDraft);
      return updatedDraft;
    }
    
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

  // Pass mission to solver - it will respect autopilot settings and mark items as suggestions
  const draft = await solveMission(repos, householdId, mission, now, options);
  
  // Merge with existing basket instead of replacing
  const existingDraft = await repos.drafts.get(householdId);
  if (existingDraft && existingDraft.lines.length > 0 && mission.occasion !== 'recipe_dynamic') {
    // Preserve existing lines and add new ones
    const existingProductIds = new Set(existingDraft.lines.map(l => l.product_id));
    const newLines = draft.lines.filter(l => !existingProductIds.has(l.product_id));
    
    if (newLines.length > 0) {
      const mergedLines = [...existingDraft.lines, ...newLines];
      const priceOf = await priceLookup(repos);
      const mergedDraft: DraftBasket = {
        ...draft,
        lines: mergedLines,
        ...recomputeAggregates({ ...draft, lines: mergedLines }, priceOf)
      };
      await repos.drafts.put(mergedDraft);
      return mergedDraft;
    }
  }
  
  await repos.drafts.put(draft);
  return draft;
}
