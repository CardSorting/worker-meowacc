/**
 * Infographic Layout Section Builders
 * Factory for creating layout sections based on intensity
 */

import type { InfographicVariant, InfographicIntensity } from '../../../../../types/prompts.js';
import { createLevel1LayoutSection } from './level1.js';
import { createLevel2LayoutSection } from './level2.js';

/**
 * Creates the appropriate layout section based on intensity
 */
export function createLayoutSection(
  variant: InfographicVariant,
  intensity: InfographicIntensity
): string {
  if (intensity === 1) {
    return createLevel1LayoutSection(variant);
  } else {
    return createLevel2LayoutSection(variant);
  }
}

