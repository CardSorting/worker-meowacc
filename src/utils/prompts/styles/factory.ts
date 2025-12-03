/**
 * Style Factory
 * Factory for accessing style configurations
 */

import type { InfographicVariant } from '../../../types/prompts.js';
import type { StandardStyleConfig } from '../types.js';
import { KAWAII_STYLE_CONFIG } from './kawaii.js';
import { NEKOMIMI_STYLE_CONFIG } from './nekomimi.js';
import { Y2K_SPARKLE_STYLE_CONFIG } from './y2kSparkle.js';

const STYLE_REGISTRY: Record<InfographicVariant, StandardStyleConfig> = {
  kawaii: KAWAII_STYLE_CONFIG,
  nekomimi: NEKOMIMI_STYLE_CONFIG,
  'y2k-sparkle': Y2K_SPARKLE_STYLE_CONFIG,
};

/**
 * Style Factory
 */
export class StyleFactory {
  /**
   * Gets transformation section for a variant
   */
  static getTransformation(variant: InfographicVariant, isChibi = false): string {
    const style = STYLE_REGISTRY[variant];
    return isChibi ? style.chibiTransformation : style.transformation;
  }

  /**
   * Gets aesthetic section for a variant
   */
  static getAesthetic(variant: InfographicVariant): string {
    const style = STYLE_REGISTRY[variant];
    return style.aesthetic;
  }
}

