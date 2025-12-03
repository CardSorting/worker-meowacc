/**
 * Infographic Header Section Builder
 * Creates header sections for infographic prompts
 */

import type { InfographicVariant, InfographicIntensity } from '../../../../types/prompts.js';

/**
 * Creates the header section for infographic prompts
 */
export function createInfographicHeader(
  variant: InfographicVariant,
  intensity: InfographicIntensity
): string {
  const variantName = getVariantName(variant);
  const qualityNote = intensity === 2 
    ? '\n⚠️ CRITICAL: Professional anatomy required - NO distortion, warped features, or broken anatomy!'
    : '';
  
  const levelNote = intensity === 1
    ? '\n📚 LEVEL 1: Children\'s educational poster style - Pastel colors, chibi characters, kawaii vibes. Includes Learning Objectives, Vocabulary, Main Content, Examples, and Review sections.'
    : '';
  
  return `Transform this image into a professional ${variantName} anime cat girl infographic with Y2K aesthetic.${levelNote}${qualityNote}

INFOGRAPHIC TRANSFORMATION - ${variantName.toUpperCase()} VARIANT
${intensity === 1 ? 'LEVEL 1: CHILDREN\'S EDUCATIONAL POSTER' : ''}
${intensity === 2 ? 'LEVEL 2: EXTREME CHAOTIC CORPORATE × GYARU CAT GIRL' : ''}`;
}

/**
 * Gets the display name for a variant
 */
function getVariantName(variant: InfographicVariant): string {
  switch (variant) {
    case 'kawaii':
      return 'kawaii';
    case 'nekomimi':
      return 'nekomimi';
    case 'y2k-sparkle':
      return 'Y2K sparkle';
    default:
      return 'kawaii';
  }
}

