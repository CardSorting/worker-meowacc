/**
 * Infographic Output Section Builders
 * Factory for creating output sections based on intensity
 */

import type { InfographicVariant, InfographicIntensity } from '../../../../../types/prompts.js';
import { createLevel1OutputSection } from './level1.js';
import { createLevel2OutputSection } from './level2.js';

/**
 * Creates the appropriate output section based on intensity
 */
export function createOutputSection(
  variant: InfographicVariant,
  intensity: InfographicIntensity
): string {
  if (intensity === 1) {
    return createLevel1OutputSection(variant);
  } else {
    return createLevel2OutputSection(variant);
  }
}

