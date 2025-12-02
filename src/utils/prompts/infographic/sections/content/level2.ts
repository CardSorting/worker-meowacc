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
    ? ' (with ABSOLUTELY MAXIMUM sparkle effects everywhere - INSANE sparkle!)' 
    : ' (with EXTREME sparkle and glitter effects throughout)';

  return `CONTENT OPTIMIZATION (LEVEL 2: EXTREME CHAOTIC CORPORATE × GYARU CAT GIRL):
• Content structure:
  - Transform all content into a CRAZY CORPORATE MEETING SCENE with gyaru cat girls
  - Present data through dramatic meeting moments, presentations, and character interactions
  - Add #MEOWACC hashtag prominently in the chaotic scene design
  - Include bilingual text (English and Japanese) in speech bubbles and signs
  - Use corporate meeting elements: presentations, discussions, dramatic reveals
  
• Engagement optimization:
  - Create MAXIMUM viral-worthy chaotic scene format optimized for social sharing
  - Use EXTREME overzealous gyaru × kawaii visuals that stop scrolling${sparkleNote}
  - Transform statistics into dramatic "meeting announcements" or "corporate reveals"
  - Make data into memorable chaotic scenes with gyaru cat girls reacting dramatically
  - Ensure mobile-friendly aspect ratio (vertical 9:16 or square 1:1 recommended)
  
• The balanced chaotic scene should include:
  - Multiple gyaru cat girl characters in corporate setting (well-positioned, not random)
  - Dramatic poses, expressions, and interactions (organized composition)
  - Corporate meeting elements: tables, screens, presentations, documents (strategically placed)
  - Data displayed as meeting content: charts on screens, numbers in speech bubbles, statistics as props (clearly visible)
  - Energetic but organized: papers strategically placed, sparkles used purposefully, exaggerated but readable reactions
  - Gyaru fashion elements: platform shoes, dramatic makeup, flashy outfits, accessories (detailed and consistent)
  - Clear panel structure: Well-composed panels or sections with clear focal points
  - Visual flow: Easy to follow the story and data through the scene
  - Balanced chaos: Fun and energetic but organized and comprehensible
  
• CRITICAL CHARACTER QUALITY ASSURANCE:
  - PROFESSIONAL ANATOMY: All characters must be drawn with proper human anatomy - correct proportions, no distortion
  - FACE QUALITY: Well-structured faces - proper eye placement, correct nose and mouth proportions, no warped features
  - BODY STRUCTURE: Realistic anime proportions - proper limb lengths, correct torso structure, natural body curves
  - HAND QUALITY: Properly drawn hands with 5 fingers each, correct hand structure, no distorted or missing fingers
  - PERSPECTIVE ACCURACY: Characters drawn in correct perspective - no stretched or compressed body parts
  - CONSISTENT STYLING: Each character maintains consistent appearance, proportions, and style throughout
  - NO ARTIFACTS: No distorted faces, no broken anatomy, no warped features, no stretched limbs
  - HIGH ART QUALITY: Professional manga/comic art style with clean lines, proper shading, and polished rendering
  
• Quality assurance:
  - High quality manga/comic art style with professional polish and proper character anatomy
  - Consistent EXTREME chaotic gyaru × kawaii aesthetic throughout (INSANELY chaotic but fun!)
  - Error-free text in speech bubbles and corporate elements
  - All original data still present and accessible through the chaotic corporate meeting scene
  - All characters must be well-drawn with NO distortion, NO warped features, NO broken anatomy`;
}

