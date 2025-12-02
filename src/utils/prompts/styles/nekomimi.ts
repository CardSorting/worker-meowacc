/**
 * Nekomimi Style
 * Cat girl focused style with enhanced nekomimi features
 */

import { Y2K_KAWAII_AESTHETIC } from '../sections/aesthetic.js';
import { ANIME_CAT_GIRL_TRANSFORMATION, CHIBI_ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation.js';
import type { StandardStyleConfig } from '../types.js';
import { SparkleIntensity } from '../types.js';

export const NEKOMIMI_AESTHETIC = Y2K_KAWAII_AESTHETIC;

/**
 * Nekomimi-specific transformation with enhanced cat features
 */
export const NEKOMIMI_TRANSFORMATION = `ANIME CAT GIRL TRANSFORMATION (DETAILED):
• Convert ALL people and characters into cute nekomimi (cat girl) style with high-quality anime art:
  
  ESSENTIAL FEATURES:
  - Cat ears (nekomimi): Fluffy, expressive cat ears matching or complementing hair color, positioned naturally on head
    * Extra emphasis on cat ear expressiveness (twitching, perking up)
    * Cat ear accessories or decorations if appropriate
  - Eyes: Large, expressive anime-style eyes (1.5-2x normal size) with:
    * Vibrant colors (sapphire blue, emerald green, amethyst purple, rose pink)
    * Cat-like eye shape with vertical pupils (optional, for extra nekomimi effect)
    * Detailed highlights, sparkles, and reflections
    * Long, fluttery eyelashes
    * Expressive eyebrows
  - Hair: Stylized anime hair with vibrant colors, soft gradients, Y2K aesthetic (pastels, holographic highlights)
  - Face: Kawaii facial features (soft rounded cheeks, small nose, expressive mouth) while maintaining recognition
  - Body & Pose: Maintain original pose and composition with anime-style proportions
  - Clothing: Transform to Y2K kawaii fashion (pastels, cute patterns, anime style)
  - Expression: Enhance original emotion with kawaii expressiveness
  
  QUALITY STANDARDS:
  • High detail: Clean lines, proper shading, professional anime art style
  • Recognition: Keep subjects recognizable through key features
  • Consistency: Cohesive nekomimi anime cat girl aesthetic throughout
  • Nekomimi emphasis: Cat girl characteristics prominently featured`;

/**
 * Nekomimi chibi transformation
 */
export const NEKOMIMI_CHIBI_TRANSFORMATION = `ANIME CAT GIRL TRANSFORMATION (DETAILED):
• Convert ALL people and characters into cute nekomimi (cat girl) style with kawaii chibi proportions:
  
  ESSENTIAL FEATURES:
  - Cat ears (nekomimi): Fluffy, expressive cat ears matching or complementing hair color, positioned naturally on head
    * Extra emphasis on cat ear expressiveness (twitching, perking up)
    * Cat ear accessories or decorations if appropriate
  - Eyes: Large, expressive anime-style eyes (2-3x normal size for chibi style) with:
    * Vibrant colors (sapphire blue, emerald green, amethyst purple, rose pink)
    * Cat-like eye shape with vertical pupils (optional, for extra nekomimi effect)
    * Detailed highlights, sparkles, and reflections
    * Long, fluttery eyelashes
    * Expressive eyebrows
    * Extra sparkles for moe-moe effect
  - Hair: Stylized anime hair with vibrant colors, soft gradients, kawaii aesthetic (pastels, holographic highlights)
  - Face: Kawaii chibi facial features:
    * Large head relative to body (chibi proportions: 2-3 heads tall)
    * Soft, rounded cheeks with subtle blush
    * Small, delicate nose
    * Expressive mouth
    * Maintain recognition while enhancing cuteness
  - Body & Pose: Chibi proportions with:
    * Large head, small body (adorable chibi style)
    * Maintain original pose and composition
    * Exaggerated cuteness in proportions
    * Small hands and feet (chibi style)
    * Optional: Cat tail if appropriate for the character
  - Clothing: Transform to kawaii fashion (pastels, cute patterns, anime style, frills, bows)
  - Expression: Maximum kawaii expressiveness with moe-moe vibes
  
  QUALITY STANDARDS:
  • High detail: Clean lines, proper shading, professional anime art style
  • Recognition: Keep subjects recognizable through key features
  • Consistency: Cohesive nekomimi anime cat girl chibi aesthetic throughout
  • Moe-moe vibes: Extra cute, heart-meltingly adorable
  • Nekomimi emphasis: Cat girl characteristics prominently featured`;

export const NEKOMIMI_STYLE_CONFIG = {
  name: 'nekomimi',
  displayName: 'Nekomimi',
  aesthetic: NEKOMIMI_AESTHETIC,
  transformation: NEKOMIMI_TRANSFORMATION,
  chibiTransformation: NEKOMIMI_CHIBI_TRANSFORMATION,
  sparkleIntensity: SparkleIntensity.STANDARD,
  colorPalette: {
    primary: ['Soft pink', 'Lavender', 'Baby blue', 'Mint green', 'Peach'] as const,
    effects: ['Holographic gradients', 'Sparkles', 'Glitter', 'Glow', 'Shimmer'] as const,
  },
  specialFeatures: ['Enhanced cat ears', 'Cat-like eyes', 'Optional cat tail'] as const,
} as const satisfies StandardStyleConfig & { readonly specialFeatures: readonly string[] };
