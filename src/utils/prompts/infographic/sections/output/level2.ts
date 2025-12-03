/**
 * Infographic Output Section Builder - Level 2
 * Creates output sections for Level 2 (Chaotic Corporate × Gyaru Cat Girl) infographics
 */

import type { InfographicVariant } from '../../../../../types/prompts.js';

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

/**
 * Creates the output section for Level 2 infographics
 */
export function createLevel2OutputSection(variant: InfographicVariant): string {
  const variantName = getVariantName(variant);
  const sparkleNote = variant === 'y2k-sparkle' 
    ? '• MAXIMUM sparkle effects on key elements\n' 
    : '• Heavy sparkle and glitter effects throughout\n';

  return `OUTPUT REQUIREMENTS (Chaotic Corporate × Gyaru Cat Girl):
• Fun, well-organized ${variantName} gyaru cat girl corporate meeting storyboard
• Engaging scene: Corporate meeting meets gyaru fashion meets nekomimi cat girls
• Balanced transformation: Data presented through organized gyaru cat girl meeting scene
• Strategic gyaru × kawaii styling (chaotic but organized and fun!)
${sparkleNote}• Consistent chaotic gyaru × Y2K aesthetic (energetic but well-composed)
• Corporate meeting setting with gyaru cat girls presenting, discussing, reacting to data
• ALL original data retained and presented through the organized scene
• Data shown in speech bubbles, presentation screens, signs, visual elements (clearly readable)
• Storyboard format that makes data MORE engaging
• Clear visual hierarchy: Fun chaos but organized and easy to follow
• #MEOWACC hashtag integrated prominently

CRITICAL CHARACTER QUALITY:
• PROFESSIONAL ANATOMY: Correct human proportions, NO distortion
• Face quality: Proper eye, nose, mouth placement - NO warped features
• Body structure: Realistic anime proportions - NO stretched parts
• Hands: 5 fingers each - NO distorted or missing fingers
• Perspective: Correct perspective - NO compressed or stretched parts
• Consistency: Each character maintains appearance throughout
• Professional art: Clean lines, proper shading, polished rendering
• NO distorted faces, broken anatomy, warped features, or stretched limbs

Ready for immediate use across all platforms`;
}
