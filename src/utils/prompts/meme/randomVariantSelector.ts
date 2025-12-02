/**
 * Random Variant Selector
 * Simple wrapper around base variant selector for random selection
 * Uses base utilities to avoid circular dependencies
 */

import { MemeVariant } from '../types.js';
import { selectVariantWithVariety, selectPureRandomVariant as baseSelectPureRandom } from './baseVariantSelector.js';

/**
 * Selects a random variant with variety management
 * Delegates to base selector for consistency
 */
export function selectRandomVariantWithVariety(): MemeVariant {
  return selectVariantWithVariety();
}

/**
 * Selects a pure random variant without variety management
 * Useful for first-time selection or when variety is not needed
 */
export function selectPureRandomVariant(): MemeVariant {
  return baseSelectPureRandom();
}

