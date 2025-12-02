/**
 * Variety Weight Calculator
 * Calculates weights based on variety management
 * Separated to avoid circular dependencies
 */

import { MemeVariant } from '../types.js';
import { getVarietyManager } from './varietyManager.js';

/**
 * Calculates variety-adjusted weight for a variant
 * Returns a weight multiplier based on variety management
 */
export function calculateVarietyWeight(variant: MemeVariant): number {
  const varietyManager = getVarietyManager();
  const boost = varietyManager.calculateVarietyBoost(variant);
  const penalty = varietyManager.calculateVarietyPenalty(variant);
  
  // Base weight with variety adjustments
  return 1.0 + boost - (penalty * 0.5);
}

/**
 * Gets recent variants to avoid
 */
export function getRecentVariantsToAvoid(): Set<MemeVariant> {
  const varietyManager = getVarietyManager();
  return varietyManager.getRecentVariants();
}

/**
 * Records usage of a variant
 */
export function recordVariantUsage(variant: MemeVariant): void {
  const varietyManager = getVarietyManager();
  varietyManager.recordUsage(variant);
}

/**
 * Checks if variety management should be applied
 */
export function shouldApplyVariety(): boolean {
  const varietyManager = getVarietyManager();
  return varietyManager.getHistorySize() > 0;
}

/**
 * Gets recent variants (with optional count limit)
 */
export function getRecentVariants(count?: number): Set<MemeVariant> {
  const varietyManager = getVarietyManager();
  return varietyManager.getRecentVariants(count);
}

/**
 * Gets recent categories
 */
export function getRecentCategories(count?: number): Set<string> {
  const varietyManager = getVarietyManager();
  return varietyManager.getRecentCategories(count);
}

/**
 * Gets history size
 */
export function getHistorySize(): number {
  const varietyManager = getVarietyManager();
  return varietyManager.getHistorySize();
}

/**
 * Gets distribution statistics
 */
export function getDistributionStats() {
  const varietyManager = getVarietyManager();
  return varietyManager.getDistributionStats();
}

