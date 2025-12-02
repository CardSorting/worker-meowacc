/**
 * Regular Image Prompt Builder
 * Builds prompts for regular image transformations
 */

import { BasePromptBuilder } from './BasePromptBuilder.js';
import { ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation.js';
import { HASHTAG_ADDITION } from '../sections/preservation.js';

export class RegularImagePromptBuilder extends BasePromptBuilder {
  build(): string {
    this.addHeader();
    this.addTransformationSection();
    this.addSocialMediaFramingSection();
    this.addAestheticSection();
    this.addContentSection();
    return this.combineSections();
  }

  private addHeader(): void {
    this.addSection(`Transform this image into a kawaii anime cat girl meme with Y2K aesthetic and social media post framing.

═══════════════════════════════════════════════════════════════
TRANSFORMATION REQUIREMENTS
═══════════════════════════════════════════════════════════════`);
  }

  private addTransformationSection(): void {
    this.addSection(ANIME_CAT_GIRL_TRANSFORMATION);
  }

  private addSocialMediaFramingSection(): void {
    this.addSection(`SOCIAL MEDIA POST FRAMING:
• Create authentic social media post container (Twitter/X or Instagram style)
• Add profile header with avatar, username, and handle
• Include engagement buttons (heart, comment, share) with realistic metrics
• Add timestamp and platform UI elements
• Use authentic platform color scheme and layout`);
  }

  private addAestheticSection(): void {
    this.addSection(`Y2K KAWAII AESTHETIC (DETAILED):
• Color palette: Vibrant Y2K kawaii colors:
  - Pastels: Soft pink (#FFB6C1), lavender (#E6E6FA), baby blue (#87CEEB), mint green (#98FB98), peach (#FFDAB9), butter yellow (#FFFACD)
  - Holographic gradients: Iridescent rainbow effects that shift with light (pink→purple→blue→green)
  - Neon accents: Subtle neon pink, purple, cyan highlights for pop
  - Soft gradients: Smooth color transitions throughout
• Visual effects:
  - Holographic effects: Iridescent, rainbow-shifting surfaces on UI elements and backgrounds
  - Sparkles: Twinkling star effects scattered throughout
  - Glitter: Shimmering particle effects on key elements
  - Glow: Soft, ethereal glow around important elements
  - Shimmer: Light-reflecting surfaces
• Styling elements:
  - Manga panel style borders: Decorative borders with cute patterns
  - Cute decorative elements: Stars, hearts, sparkles, flowers
  - Soft shadows: Gentle, rounded shadows for depth
  - Rounded corners: Soft, friendly shapes
• Overall design: Cute, vibrant, eye-catching, cohesive Y2K aesthetic throughout`);
  }

  private addContentSection(): void {
    this.addSection(`CONTENT REQUIREMENTS:
• Include bilingual text (English and Japanese)
• Add #MEOWACC hashtag prominently
• Create engaging, viral-worthy social media post format
• High quality, professional appearance`);
  }
}

