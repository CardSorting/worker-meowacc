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
    ? '\n\n⚠️ CRITICAL: All characters must be drawn with PROFESSIONAL ANATOMY - NO distortion, NO warped features, NO broken anatomy. Maintain proper proportions even in chaotic scenes!'
    : '';
  
  const levelNote = intensity === 1
    ? '\n\n📚 LEVEL 1: Transform into a CHILDREN\'S SCHOOLROOM EDUCATIONAL POSTER - Pastel colors, chibi characters, kawaii vibes. Make corporate data easy to understand for average people with friendly, approachable visuals!\n\n🎓 CLASSROOM POSTER FORMAT REQUIRED: Must include Learning Objectives, Vocabulary Section, Main Content with Visual Aids, Examples, and Summary/Review sections - exactly like educational posters found in elementary school classrooms!'
    : '';
  
  return `Transform this image into a professional, world-class ${variantName} anime cat girl infographic with Y2K aesthetic optimized for maximum engagement and visual appeal.${levelNote}${qualityNote}

═══════════════════════════════════════════════════════════════
INFOGRAPHIC TRANSFORMATION - ${variantName.toUpperCase()} VARIANT
${intensity === 1 ? 'LEVEL 1: CHILDREN\'S EDUCATIONAL POSTER STYLE' : ''}
${intensity === 2 ? 'LEVEL 2: EXTREME CHAOTIC CORPORATE × GYARU CAT GIRL' : ''}
═══════════════════════════════════════════════════════════════`;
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

