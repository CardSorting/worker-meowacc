/**
 * Y2K Sparkle Style
 * Maximum sparkle variant with enhanced effects
 */

import { Y2K_SPARKLE_AESTHETIC as Y2K_SPARKLE_AESTHETIC_SECTION } from '../sections/aesthetic.js';
import { ANIME_CAT_GIRL_TRANSFORMATION, CHIBI_ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation.js';
import type { StandardStyleConfig } from '../types.js';
import { SparkleIntensity } from '../types.js';

export const Y2K_SPARKLE_AESTHETIC = Y2K_SPARKLE_AESTHETIC_SECTION;

/**
 * Y2K Sparkle transformation with maximum sparkle effects
 */
export const Y2K_SPARKLE_TRANSFORMATION = `ANIME CAT GIRL TRANSFORMATION (DETAILED):
• Convert ALL people and characters into cute nekomimi (cat girl) style with high-quality anime art:
  
  ESSENTIAL FEATURES:
  - Cat ears (nekomimi): Fluffy, expressive cat ears matching or complementing hair color, positioned naturally on head
  - Eyes: Large, expressive anime-style eyes (1.5-2x normal size) with:
    * Vibrant colors (sapphire blue, emerald green, amethyst purple, rose pink)
    * Detailed highlights, sparkles, and reflections (MAXIMUM SPARKLE)
    * Long, fluttery eyelashes
    * Expressive eyebrows
  - Hair: Stylized anime hair with vibrant colors, soft gradients, Y2K aesthetic (pastels, holographic highlights, iridescent effects)
  - Face: Kawaii facial features (soft rounded cheeks, small nose, expressive mouth) while maintaining recognition
  - Body & Pose: Maintain original pose and composition with anime-style proportions
  - Clothing: Transform to Y2K kawaii fashion (pastels, cute patterns, anime style, holographic materials)
  - Expression: Enhance original emotion with kawaii expressiveness
  
  QUALITY STANDARDS:
  • High detail: Clean lines, proper shading, professional anime art style
  • Recognition: Keep subjects recognizable through key features
  • Consistency: Cohesive anime cat girl aesthetic throughout
  • Maximum sparkle: Y2K sparkle effects throughout`;

/**
 * Y2K Sparkle chibi transformation
 */
export const Y2K_SPARKLE_CHIBI_TRANSFORMATION = `ANIME CAT GIRL TRANSFORMATION (DETAILED):
• Convert ALL people and characters into cute nekomimi (cat girl) style with kawaii chibi proportions:
  
  ESSENTIAL FEATURES:
  - Cat ears (nekomimi): Fluffy, expressive cat ears matching or complementing hair color, positioned naturally on head
  - Eyes: Large, expressive anime-style eyes (2-3x normal size for chibi style) with:
    * Vibrant colors (sapphire blue, emerald green, amethyst purple, rose pink)
    * Detailed highlights, sparkles, and reflections (MAXIMUM SPARKLE)
    * Long, fluttery eyelashes
    * Expressive eyebrows
    * EXTRA sparkles for moe-moe effect (maximum density)
  - Hair: Stylized anime hair with vibrant colors, soft gradients, Y2K aesthetic (pastels, holographic highlights, iridescent effects)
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
  - Clothing: Transform to Y2K kawaii fashion (pastels, cute patterns, anime style, frills, bows, holographic materials)
  - Expression: Maximum kawaii expressiveness with moe-moe vibes
  
  QUALITY STANDARDS:
  • High detail: Clean lines, proper shading, professional anime art style
  • Recognition: Keep subjects recognizable through key features
  • Consistency: Cohesive anime cat girl chibi aesthetic throughout
  • Moe-moe vibes: Extra cute, heart-meltingly adorable
  • Maximum sparkle: Y2K sparkle effects throughout`;

export const Y2K_SPARKLE_STYLE_CONFIG = {
  name: 'y2k-sparkle',
  displayName: 'Y2K Sparkle',
  aesthetic: Y2K_SPARKLE_AESTHETIC,
  transformation: Y2K_SPARKLE_TRANSFORMATION,
  chibiTransformation: Y2K_SPARKLE_CHIBI_TRANSFORMATION,
  sparkleIntensity: SparkleIntensity.MAXIMUM,
  colorPalette: {
    primary: ['Soft pink', 'Lavender', 'Baby blue', 'Mint green', 'Peach'] as const,
    effects: ['Enhanced holographic gradients', 'EXTRA sparkles', 'EXTRA glitter', 'Enhanced glow', 'Maximum shimmer'] as const,
  },
  specialFeatures: ['Maximum sparkle density', 'Enhanced iridescent effects', 'Holographic materials'] as const,
} as const satisfies StandardStyleConfig & { readonly specialFeatures: readonly string[] };
