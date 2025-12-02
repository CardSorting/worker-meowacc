/**
 * Style Factory
 * Factory pattern for creating style configurations with modern TypeScript
 */

import type { InfographicVariant } from '../../../types/prompts.js';
import type { StyleConfig, StandardStyleConfig } from '../types.js';
import {
  KAWAII_STYLE_CONFIG,
  NEKOMIMI_STYLE_CONFIG,
  Y2K_SPARKLE_STYLE_CONFIG,
  MEME_STYLE_CONFIG,
} from './index.js';

/**
 * Style variant type
 */
export type StyleVariant = InfographicVariant | 'meme';

/**
 * Style registry map for type-safe lookups
 */
const STYLE_REGISTRY: Readonly<Record<StyleVariant, StyleConfig>> = {
  kawaii: KAWAII_STYLE_CONFIG,
  nekomimi: NEKOMIMI_STYLE_CONFIG,
  'y2k-sparkle': Y2K_SPARKLE_STYLE_CONFIG,
  meme: MEME_STYLE_CONFIG,
} as const;

/**
 * Style Factory
 * Creates style configurations based on variant with type safety
 */
export class StyleFactory {
  /**
   * Gets style configuration for a variant
   * @throws {Error} if variant is not found
   */
  static getStyle(variant: StyleVariant): StyleConfig {
    const style = STYLE_REGISTRY[variant];
    if (!style) {
      throw new Error(`Style variant "${variant}" not found`);
    }
    return style;
  }

  /**
   * Gets transformation section for a variant
   */
  static getTransformation(variant: StyleVariant, isChibi = false): string {
    const style = this.getStyle(variant);
    
    // Type guard to check if style has chibi transformation
    if (isChibi && 'chibiTransformation' in style) {
      return (style as StandardStyleConfig).chibiTransformation;
    }
    
    return style.transformation;
  }

  /**
   * Gets aesthetic section for a variant
   * Returns empty string for meme style
   */
  static getAesthetic(variant: StyleVariant): string {
    const style = this.getStyle(variant);
    return 'aesthetic' in style ? style.aesthetic : '';
  }

  /**
   * Gets all available style variants
   */
  static getAvailableVariants(): readonly StyleVariant[] {
    return Object.keys(STYLE_REGISTRY) as StyleVariant[];
  }

  /**
   * Checks if a variant exists
   */
  static hasVariant(variant: string): variant is StyleVariant {
    return variant in STYLE_REGISTRY;
  }
}
