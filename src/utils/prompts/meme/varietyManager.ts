/**
 * Variety Manager for Meme Variants
 * Tracks usage history and ensures variety in random selection
 * Prevents repetition and ensures fair distribution over time
 */

import { MemeVariant } from '../types.js';
import { MEME_VARIANT_CATEGORIES, getMemeVariantCategory } from './variantRegistry.js';
import { MemeTemplateFactory } from '../styles/templates/factory.js';

/**
 * Usage history entry for a variant
 */
interface VariantUsage {
  variant: MemeVariant;
  timestamp: number;
  category: string;
}

/**
 * Variety Manager
 * Singleton pattern for tracking variant usage across sessions
 */
class VarietyManager {
  private usageHistory: VariantUsage[] = [];
  private readonly maxHistorySize = 100; // Keep last 100 selections
  private readonly recencyWindow = 10; // Avoid repeating within last 10 selections
  private readonly categoryWindow = 5; // Prefer different category within last 5 selections
  private readonly decayFactor = 0.85; // Weight decay factor for older entries

  /**
   * Records a variant usage
   */
  recordUsage(variant: MemeVariant): void {
    const usage: VariantUsage = {
      variant,
      timestamp: Date.now(),
      category: getMemeVariantCategory(variant),
    };

    this.usageHistory.push(usage);

    // Keep history size manageable
    if (this.usageHistory.length > this.maxHistorySize) {
      this.usageHistory.shift();
    }
  }

  /**
   * Gets recently used variants (within recency window)
   */
  getRecentVariants(count: number = this.recencyWindow): Set<MemeVariant> {
    const recent = this.usageHistory.slice(-count);
    return new Set(recent.map(u => u.variant));
  }

  /**
   * Gets recently used categories
   */
  getRecentCategories(count: number = this.categoryWindow): Set<string> {
    const recent = this.usageHistory.slice(-count);
    return new Set(recent.map(u => u.category));
  }

  /**
   * Gets usage count for a variant
   */
  getUsageCount(variant: MemeVariant): number {
    return this.usageHistory.filter(u => u.variant === variant).length;
  }

  /**
   * Gets usage count for a category
   */
  getCategoryUsageCount(category: string): number {
    return this.usageHistory.filter(u => u.category === category).length;
  }

  /**
   * Calculates variety penalty for a variant
   * Higher penalty = less likely to be selected
   * Enhanced with temporal decay for better long-term variety
   */
  calculateVarietyPenalty(variant: MemeVariant): number {
    const recentVariants = this.getRecentVariants();
    const recentCategories = this.getRecentCategories();
    const category = getMemeVariantCategory(variant);
    const now = Date.now();
    const decayWindow = 3600000; // 1 hour in milliseconds

    let penalty = 0;

    // Strong penalty if variant was used recently (with temporal decay)
    const variantUsages = this.usageHistory
      .map((u, index) => ({ ...u, index }))
      .filter(u => u.variant === variant)
      .reverse(); // Most recent first

    if (variantUsages.length > 0) {
      // Calculate penalty based on recency with temporal decay
      for (const usage of variantUsages.slice(0, 5)) { // Check last 5 usages
        const age = now - usage.timestamp;
        const recencyIndex = this.usageHistory.length - 1 - usage.index;
        
        if (recencyIndex < this.recencyWindow) {
          // Very recent usage - strong penalty
          const recency = Math.max(0, this.recencyWindow - recencyIndex);
          const temporalDecay = Math.min(1.0, age / decayWindow); // Decay over time
          penalty += recency * 0.5 * (1.0 - temporalDecay * 0.5); // Decay reduces penalty
        } else if (age < decayWindow) {
          // Recent but outside recency window - moderate penalty with decay
          const temporalDecay = age / decayWindow;
          penalty += 0.2 * (1.0 - temporalDecay);
        }
      }
    }

    // Moderate penalty if category was used recently (with temporal decay)
    if (recentCategories.has(category)) {
      const categoryUsages = this.usageHistory
        .filter(u => u.category === category)
        .reverse()
        .slice(0, 3); // Last 3 category usages
      
      if (categoryUsages.length > 0) {
        const mostRecent = categoryUsages[0]!;
        const age = now - mostRecent.timestamp;
        const temporalDecay = Math.min(1.0, age / decayWindow);
        penalty += 0.3 * (1.0 - temporalDecay * 0.5);
      }
    }

    // Small penalty based on overall usage count (encourage less-used variants)
    // This penalty also decays over time
    const usageCount = this.getUsageCount(variant);
    const oldestUsage = variantUsages[variantUsages.length - 1];
    if (oldestUsage) {
      const oldestAge = now - oldestUsage.timestamp;
      const longTermDecay = Math.min(1.0, oldestAge / (decayWindow * 24)); // Decay over 24 hours
      penalty += usageCount * 0.1 * (1.0 - longTermDecay * 0.7);
    } else {
      penalty += usageCount * 0.1;
    }

    return penalty;
  }

  /**
   * Calculates variety boost for a variant
   * Higher boost = more likely to be selected
   * Enhanced with temporal awareness for better long-term distribution
   */
  calculateVarietyBoost(variant: MemeVariant): number {
    const recentVariants = this.getRecentVariants();
    const recentCategories = this.getRecentCategories();
    const category = getMemeVariantCategory(variant);
    const now = Date.now();
    const decayWindow = 3600000; // 1 hour

    let boost = 0;

    // Boost if variant hasn't been used recently
    if (!recentVariants.has(variant)) {
      boost += 1.5;
      
      // Additional boost if it's been a long time since last use
      const variantUsages = this.usageHistory
        .filter(u => u.variant === variant)
        .reverse();
      
      if (variantUsages.length > 0) {
        const lastUsage = variantUsages[0]!;
        const age = now - lastUsage.timestamp;
        if (age > decayWindow * 2) { // More than 2 hours
          boost += 0.5;
        } else if (age > decayWindow) { // More than 1 hour
          boost += 0.3;
        }
      } else {
        // Never used - maximum boost
        boost += 2.0;
      }
    }

    // Boost if category hasn't been used recently
    if (!recentCategories.has(category)) {
      boost += 0.8;
      
      // Additional boost if category hasn't been used in a while
      const categoryUsages = this.usageHistory
        .filter(u => u.category === category)
        .reverse();
      
      if (categoryUsages.length > 0) {
        const lastCategoryUsage = categoryUsages[0]!;
        const age = now - lastCategoryUsage.timestamp;
        if (age > decayWindow * 2) {
          boost += 0.4;
        }
      }
    }

    // Boost for less-used variants (encourage exploration)
    const usageCount = this.getUsageCount(variant);
    const totalUsage = this.usageHistory.length;
    if (totalUsage > 0) {
      const usageRatio = usageCount / totalUsage;
      if (usageRatio < 0.01) { // Less than 1% of total usage
        boost += 1.2;
      } else if (usageRatio < 0.02) { // Less than 2% of total usage
        boost += 0.6;
      } else if (usageRatio < 0.05) { // Less than 5% of total usage
        boost += 0.3;
      }
    } else {
      // No history yet - boost all variants equally
      boost += 0.5;
    }

    return boost;
  }

  /**
   * Gets distribution statistics
   */
  getDistributionStats(): {
    totalSelections: number;
    uniqueVariants: number;
    categoryDistribution: Record<string, number>;
    leastUsedVariants: MemeVariant[];
    mostUsedVariants: MemeVariant[];
  } {
    const uniqueVariants = new Set(this.usageHistory.map(u => u.variant));
    const categoryDistribution: Record<string, number> = {};

    this.usageHistory.forEach(u => {
      categoryDistribution[u.category] = (categoryDistribution[u.category] || 0) + 1;
    });

    // Find least and most used variants
    const variantCounts = new Map<MemeVariant, number>();
    this.usageHistory.forEach(u => {
      variantCounts.set(u.variant, (variantCounts.get(u.variant) || 0) + 1);
    });

    const sortedVariants = Array.from(variantCounts.entries())
      .sort((a, b) => a[1] - b[1]);

    const leastUsed = sortedVariants.slice(0, 10).map(([v]) => v);
    const mostUsed = sortedVariants.slice(-10).reverse().map(([v]) => v);

    return {
      totalSelections: this.usageHistory.length,
      uniqueVariants: uniqueVariants.size,
      categoryDistribution,
      leastUsedVariants: leastUsed,
      mostUsedVariants: mostUsed,
    };
  }

  /**
   * Clears usage history (useful for testing or reset)
   */
  clearHistory(): void {
    this.usageHistory = [];
  }

  /**
   * Gets the current history size
   */
  getHistorySize(): number {
    return this.usageHistory.length;
  }
}

// Singleton instance
let varietyManagerInstance: VarietyManager | null = null;

/**
 * Gets the variety manager instance
 */
export function getVarietyManager(): VarietyManager {
  if (!varietyManagerInstance) {
    varietyManagerInstance = new VarietyManager();
  }
  return varietyManagerInstance;
}

/**
 * Resets the variety manager (useful for testing)
 */
export function resetVarietyManager(): void {
  varietyManagerInstance = null;
}

