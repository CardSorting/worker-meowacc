/**
 * Infographic Layout Section Builder - Level 2
 * Creates layout sections for Level 2 (Chaotic Corporate × Gyaru Cat Girl) infographics
 */

import type { InfographicVariant } from '../../../../../types/prompts.js';

/**
 * Creates the layout section for Level 2 infographics
 */
export function createLevel2LayoutSection(variant: InfographicVariant): string {
  const sparkleNote = variant === 'y2k-sparkle' 
    ? 'Extra sparkles around important data points and characters' 
    : 'Heavy sparkles as dramatic accents';

  return `LAYOUT & DESIGN (Chaotic Corporate × Gyaru Cat Girl):
• Transform data into a fun corporate meeting scene with gyaru cat girls
• Well-organized storyboard format: Chaotic but structured, fun but readable
• Scene: Corporate boardroom/office with gyaru cat girls presenting/discussing data

VISUAL STYLE:
• Gyaru fashion: Tanned skin, dramatic makeup, flashy fashion, platform shoes, bleached hair
• Corporate setting: Boardroom tables, presentation screens, charts, business attire mixed with gyaru fashion
• Vibrant colors: Hot pink, neon purple, electric blue, gold - high saturation
• ${sparkleNote}
• Panel structure: Clear panel borders, consistent sizing, logical flow
• Backgrounds: Bold gradients, gyaru patterns (zebra stripes, leopard print), holographic effects

CHARACTERS (2-5 gyaru cat girls):
• Roles: CEO presenter, data analyst, meeting participant, cheerleader
• Style: Gyaru fashion + nekomimi (cat ears/tails), tanned skin, dramatic makeup, platform boots
• Actions: Presenting data, pointing at charts, reacting dramatically, celebrating numbers
• Expressions: Excited, shocked, confident, dramatic - very expressive
• CRITICAL: Professional anatomy required - NO distortion, warped features, or broken anatomy

CHARACTER STYLING:
• Hair: Bleached blonde, pink, purple, or colorful with extensions/curls
• Makeup: Heavy eyeliner, false lashes, colored contacts, glossy lips
• Clothing: Platform boots (5-10cm), mini skirts, crop tops, cardigans, lots of accessories
• Poses: Dramatic (hands on hips, pointing, shocked expressions, victory poses)
• Corporate mix: Some characters mix gyaru fashion with business attire

DATA VISUALIZATION:
• Charts: Bar/pie/line charts on presentation screens, whiteboards, laptops
• Visual metaphors: Growth (celebrations), Profits (happy characters/coins), Losses (concerned reactions)
• Numbers displayed as: Signs being held, banners, speech bubbles, props
• Data in meeting format: "The CEO announced...", "Our team discovered...", dramatic reveals

SCENE COMPOSITION:
• Corporate elements: Business suits + gyaru fashion, scattered papers, laptops, coffee cups
• Meeting room: Tables, chairs, presentation screens, whiteboards with colorful data
• Speech bubbles: Corporate jargon mixed with gyaru slang and cat puns
• Multiple presentation areas: Different data shown simultaneously
• Strategic chaos: Papers flying, sparkles around key data, dramatic but organized

VISUAL ELEMENTS:
• Typography: Bold, flashy but readable fonts, vibrant colors (hot pink, neon purple, gold)
• Visual connectors: Bold arrows, dramatic lines with sparkles, action lines
• Section dividers: Gyaru pattern borders, dramatic lines, character groupings
• Background patterns: Zebra stripes, leopard print, stars, hearts in vibrant colors
• Effects: Dramatic shadows, glows, lens flares, spotlights on key data

STRUCTURE & FLOW:
• Panel layout: Top-to-bottom, left-to-right, or Z-pattern reading flow
• Visual hierarchy: Size, color, position, lighting to emphasize key data
• Section breaks: Panel borders, color changes, clear transitions
• Panel composition: Each panel has clear focal point and purpose
• Information retention: ALL original data must be present and accessible

QUALITY REQUIREMENTS:
• Professional manga/comic art quality - clean lines, proper shading
• Characters: Correct human proportions, well-drawn faces, proper hands (5 fingers)
• Consistency: Each character maintains appearance throughout
• NO distortion: NO warped features, broken anatomy, or stretched body parts`;
}
