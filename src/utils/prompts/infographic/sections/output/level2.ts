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
    ? '• MAXIMUM sparkle effects used strategically on key elements for visual impact!\n' 
    : '• Heavy sparkle and glitter effects used purposefully throughout - organized chaos!\n';

  return `OUTPUT REQUIREMENTS (LEVEL 2: BALANCED CHAOTIC CORPORATE × GYARU CAT GIRL):
• FUN, WELL-ORGANIZED ${variantName} gyaru cat girl corporate meeting storyboard infographic
• ENGAGING SCENE of corporate meeting meets gyaru fashion meets nekomimi cat girls
• BALANCED transformation: corporate data presented through organized gyaru cat girl meeting scene
• Strategic gyaru × kawaii cat moe-moe styling throughout (chaotic but organized and fun!)
${sparkleNote}• Consistent balanced chaotic gyaru × Y2K aesthetic (energetic but well-composed)
• Corporate meeting setting with gyaru cat girls presenting, discussing, and reacting to data
• ALL original data retained and presented through the organized corporate meeting scene
• Data shown in speech bubbles, presentation screens, signs, and visual elements (clearly readable)
• Storyboard format that makes data MORE engaging through this wild corporate/gyaru/cat girl mashup
• Clear visual hierarchy and composition: Fun chaos but organized and easy to follow
• #MEOWACC hashtag integrated prominently in the scene design

CRITICAL CHARACTER QUALITY REQUIREMENTS:
• ALL characters must be drawn with PROFESSIONAL ANATOMY - correct human proportions, NO distortion
• Faces must be well-structured with proper eye, nose, and mouth placement - NO warped features
• Bodies must have realistic anime proportions - proper limb lengths, correct structure, NO stretched parts
• Hands must be properly drawn with 5 fingers each - NO distorted or missing fingers
• Characters must be drawn in correct perspective - NO compressed or stretched body parts
• Each character must maintain consistent appearance and proportions throughout the scene
• Professional manga/comic art quality - clean lines, proper shading, polished rendering
• ABSOLUTELY NO distorted faces, NO broken anatomy, NO warped features, NO stretched limbs
• High-quality character art that maintains proper structure even in chaotic, dynamic poses

• Ready for immediate use across all platforms`;
}

