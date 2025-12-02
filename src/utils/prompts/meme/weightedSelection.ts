/**
 * Weighted Selection Utility
 * Pure algorithm for selecting from weighted options
 * No dependencies on other meme modules to avoid circular dependencies
 */

import { MemeVariant } from '../types.js';

/**
 * Weighted item for selection
 */
export interface WeightedItem<T> {
  item: T;
  weight: number;
}

/**
 * Selects an item from a weighted list using weighted random selection
 * Pure function with no side effects
 */
export function selectFromWeighted<T>(weightedItems: Array<WeightedItem<T>>): T {
  if (weightedItems.length === 0) {
    throw new Error('Cannot select from empty weighted list');
  }

  // Calculate total weight
  const totalWeight = weightedItems.reduce((sum, item) => sum + item.weight, 0);
  
  if (totalWeight <= 0) {
    // If all weights are zero or negative, return first item
    return weightedItems[0]!.item;
  }

  // Select random value
  let random = Math.random() * totalWeight;
  
  // Find item based on weighted random
  for (const { item, weight } of weightedItems) {
    random -= weight;
    if (random <= 0) {
      return item;
    }
  }
  
  // Fallback to last item (shouldn't happen with proper weights)
  return weightedItems[weightedItems.length - 1]!.item;
}

/**
 * Creates weighted items for meme variants
 */
export function createWeightedVariants(
  variants: MemeVariant[],
  getWeight: (variant: MemeVariant) => number
): Array<WeightedItem<MemeVariant>> {
  return variants.map(variant => ({
    item: variant,
    weight: Math.max(0.1, getWeight(variant)), // Ensure minimum weight
  }));
}

