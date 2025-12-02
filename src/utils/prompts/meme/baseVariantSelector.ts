/**
 * Base Variant Selector
 * Core variant selection utilities that don't depend on other selector modules
 * Used by both random and content-aware selectors to avoid circular dependencies
 */

import { MemeVariant } from '../types.js';
import { MemeTemplateFactory } from '../styles/templates/factory.js';
import { selectFromWeighted, createWeightedVariants } from './weightedSelection.js';
import {
  calculateVarietyWeight,
  getRecentVariantsToAvoid,
  recordVariantUsage,
  shouldApplyVariety,
} from './varietyWeights.js';

/**
 * Gets all available variants (excluding 'random' and 'classic')
 */
export function getAvailableVariants(): MemeVariant[] {
  return MemeTemplateFactory.getAvailableVariants().filter(
    v => v !== 'random' && v !== 'classic'
  ) as MemeVariant[];
}

/**
 * Selects a random variant with variety management
 * Core implementation used by both random and content-aware selectors
 */
export function selectVariantWithVariety(
  candidates?: MemeVariant[],
  getWeight?: (variant: MemeVariant) => number
): MemeVariant {
  const allVariants = candidates || getAvailableVariants();
  
  // First selection - pure random
  if (!shouldApplyVariety()) {
    const variant = allVariants[Math.floor(Math.random() * allVariants.length)]!;
    recordVariantUsage(variant);
    return variant;
  }
  
  // Apply variety management - avoid recent variants
  const recentVariants = getRecentVariantsToAvoid();
  const availableVariants = allVariants.filter(v => !recentVariants.has(v));
  
  // If we've used all variants recently, allow any variant but prefer less-used ones
  const finalCandidates = availableVariants.length > 0 ? availableVariants : allVariants;
  
  // Use provided weight function or default to variety weight
  const weightFunction = getWeight || calculateVarietyWeight;
  
  // Create weighted list
  const weighted = createWeightedVariants(finalCandidates, weightFunction);
  
  // Select from weighted list
  const selectedVariant = selectFromWeighted(weighted);
  
  recordVariantUsage(selectedVariant);
  return selectedVariant;
}

/**
 * Selects a pure random variant without variety management
 */
export function selectPureRandomVariant(candidates?: MemeVariant[]): MemeVariant {
  const allVariants = candidates || getAvailableVariants();
  const variant = allVariants[Math.floor(Math.random() * allVariants.length)]!;
  recordVariantUsage(variant);
  return variant;
}

