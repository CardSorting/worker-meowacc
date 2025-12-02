/**
 * Kawaii Style
 * Standard kawaii aesthetic style
 */

import { Y2K_KAWAII_AESTHETIC } from '../sections/aesthetic';
import { ANIME_CAT_GIRL_TRANSFORMATION, CHIBI_ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation';
import type { StandardStyleConfig } from '../types';
import { SparkleIntensity } from '../types';

export const KAWAII_AESTHETIC = Y2K_KAWAII_AESTHETIC;
export const KAWAII_TRANSFORMATION = ANIME_CAT_GIRL_TRANSFORMATION;
export const KAWAII_CHIBI_TRANSFORMATION = CHIBI_ANIME_CAT_GIRL_TRANSFORMATION;

export const KAWAII_STYLE_CONFIG = {
  name: 'kawaii',
  displayName: 'Kawaii',
  aesthetic: KAWAII_AESTHETIC,
  transformation: KAWAII_TRANSFORMATION,
  chibiTransformation: KAWAII_CHIBI_TRANSFORMATION,
  sparkleIntensity: SparkleIntensity.STANDARD,
  colorPalette: {
    primary: ['Soft pink', 'Lavender', 'Baby blue', 'Mint green', 'Peach'] as const,
    effects: ['Holographic gradients', 'Sparkles', 'Glitter', 'Glow', 'Shimmer'] as const,
  },
} as const satisfies StandardStyleConfig;
