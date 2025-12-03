/**
 * Infographic Content Section Builder - Level 2
 * Creates content sections for Level 2 (Chaotic Corporate × Gyaru Cat Girl) infographics
 */

import type { InfographicVariant } from '../../../../../types/prompts.js';

/**
 * Creates the content section for Level 2 infographics
 */
export function createLevel2ContentSection(variant: InfographicVariant): string {
  const sparkleNote = variant === 'y2k-sparkle' 
    ? ' (MAXIMUM sparkle effects)' 
    : ' (EXTREME sparkle and glitter)';

  return `CONTENT OPTIMIZATION (Chaotic Corporate × Gyaru Cat Girl):
• Transform content into a crazy corporate meeting scene with gyaru cat girls
• Present data through dramatic meeting moments, presentations, character interactions
• Add #MEOWACC hashtag prominently in scene design
• Include bilingual text (English/Japanese) in speech bubbles and signs
• Optimize for viral sharing${sparkleNote}

SCENE ELEMENTS:
• Multiple gyaru cat girls in corporate setting (well-positioned, not random)
• Dramatic poses, expressions, interactions (organized composition)
• Corporate meeting elements: tables, screens, presentations, documents
• Data as meeting content: charts on screens, numbers in speech bubbles, statistics as props
• Energetic but organized: strategic placement, purposeful sparkles, readable reactions

QUALITY ASSURANCE:
• High-quality manga/comic art style with professional polish
• Consistent chaotic gyaru × kawaii aesthetic throughout
• Error-free text in speech bubbles and corporate elements
• ALL original data present and accessible through the scene
• Professional anatomy: Correct proportions, NO distortion, warped features, or broken anatomy
• Face quality: Proper eye/nose/mouth placement
• Body structure: Realistic anime proportions, proper limbs
• Hand quality: 5 fingers each, correct structure
• Perspective accuracy: No stretched or compressed parts`;
}
