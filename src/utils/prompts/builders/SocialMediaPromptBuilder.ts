/**
 * Social Media Prompt Builder
 * Builds prompts for social media post transformations
 */

import { BasePromptBuilder } from './BasePromptBuilder.js';
import {
  TEXT_PRESERVATION_SECTION,
  UI_STRUCTURE_PRESERVATION,
  HASHTAG_ADDITION,
  TRANSFORMATION_CONSISTENCY,
  QUALITY_ASSURANCE_CHECKLIST,
} from '../sections/index.js';
import { ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation.js';

export class SocialMediaPromptBuilder extends BasePromptBuilder {
  private isPreservation = true;

  constructor(isPreservation = true) {
    super();
    this.isPreservation = isPreservation;
  }

  build(): string {
    this.addHeader();
    if (this.isPreservation) {
      this.addPreservationSections();
    }
    this.addTransformationSection();
    this.addStylizationSection();
    this.addHashtagSection();
    this.addConsistencySection();
    this.addQualitySection();
    return this.combineSections();
  }

  private addHeader(): void {
    this.addSection(`Transform this social media post screencap while preserving ALL original content with pixel-perfect accuracy.

═══════════════════════════════════════════════════════════════
${this.isPreservation ? 'CRITICAL PRESERVATION REQUIREMENTS (MANDATORY - DO NOT DEVIATE)' : 'PRESERVATION REQUIREMENTS (CRITICAL - DO NOT DEVIATE)'}
═══════════════════════════════════════════════════════════════`);
  }

  private addPreservationSections(): void {
    this.addSection(TEXT_PRESERVATION_SECTION);
    this.addSection(UI_STRUCTURE_PRESERVATION);
  }

  private addTransformationSection(): void {
    this.addSection(`VISUAL TRANSFORMATION SCOPE (ONLY APPLY TO):
• PEOPLE AND CHARACTERS: Transform ALL people, faces, and characters in embedded images/photos into cute anime cat girls (nekomimi) with:

${ANIME_CAT_GIRL_TRANSFORMATION}

• Embedded images/photos within the post: Transform ALL visual content to anime cat girl style with full detail
• Profile pictures: Transform people in profile pictures to anime cat girl style while maintaining recognizability
• Background images: Apply Y2K kawaii aesthetic with pastel colors, sparkles, and cute elements
• DO NOT transform: UI elements, text, buttons, icons, or interface components`);
  }

  private addStylizationSection(): void {
    this.addSection(`STYLIZATION RULES (NON-STRUCTURAL CHANGES ONLY):
• UI colors: Apply vibrant Y2K kawaii color palette to buttons and icons:
  - Pastels: Soft pink (#FFB6C1), lavender (#E6E6FA), baby blue (#87CEEB), mint green (#98FB98), peach (#FFDAB9)
  - Holographic gradients: Iridescent rainbow effects that shift with light
  - Neon accents: Subtle neon pink, purple, and cyan highlights
• Effects: Add holographic gradients, sparkles, glitter, and shimmer effects to UI elements
• Visual enhancements: Add subtle glow effects, soft shadows, and cute decorative elements without changing structure
• Maintain functionality: All UI elements must still look like their original purpose and remain clearly clickable
• Consistency: Apply the same Y2K aesthetic across all UI elements for cohesive look`);
  }

  private addHashtagSection(): void {
    this.addSection(HASHTAG_ADDITION);
  }

  private addConsistencySection(): void {
    this.addSection(TRANSFORMATION_CONSISTENCY);
  }

  private addQualitySection(): void {
    this.addSection(QUALITY_ASSURANCE_CHECKLIST);
  }
}

