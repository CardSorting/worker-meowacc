/**
 * Infographic Content Section Builders
 * Factory for creating content sections based on intensity
 */

import type { InfographicVariant, InfographicIntensity } from '../../../../../types/prompts';
import { createLevel1ContentSection } from './level1';
import { createLevel2ContentSection } from './level2';

/**
 * Creates the appropriate content section based on intensity
 */
export function createContentSection(
  variant: InfographicVariant,
  intensity: InfographicIntensity
): string {
  if (intensity === 1) {
    return createLevel1ContentSection();
  } else {
    return createLevel2ContentSection(variant);
  }
}

