/**
 * Manga Panel Prompt Builder
 * Builds prompts for manga panel transformations
 */

import { BasePromptBuilder } from './BasePromptBuilder.js';
import { InfographicVariant } from '../../../types/prompts.js';
import { StyleFactory } from '../styles/factory.js';

export class MangaPanelPromptBuilder extends BasePromptBuilder {
  private variant: InfographicVariant;

  constructor(variant: InfographicVariant = 'kawaii') {
    super();
    this.variant = variant;
  }

  build(): string {
    this.addHeader();
    this.addTransformationSection();
    this.addMangaPanelStylingSection();
    this.addAestheticSection();
    this.addContentSection();
    this.addOutputSection();
    return this.combineSections();
  }

  private addHeader(): void {
    const variantName = this.getVariantName();
    this.addSection(`Transform this image into a vertical manga panel with anime cat girl, kawaii chibi moe-moe vibes${this.variant === 'y2k-sparkle' ? ', with maximum Y2K sparkle aesthetic' : this.variant === 'nekomimi' ? ', emphasizing nekomimi (cat girl) characteristics' : ''}.

═══════════════════════════════════════════════════════════════
MANGA PANEL TRANSFORMATION - ${variantName.toUpperCase()} CHIBI STYLE
═══════════════════════════════════════════════════════════════`);
  }

  private getVariantName(): string {
    switch (this.variant) {
      case 'kawaii':
        return 'KAWAII';
      case 'nekomimi':
        return 'NEKOMIMI';
      case 'y2k-sparkle':
        return 'Y2K SPARKLE';
      default:
        return 'KAWAII';
    }
  }

  private addTransformationSection(): void {
    // Use chibi transformation for manga panels
    const transformation = StyleFactory.getTransformation(this.variant, true);
    this.addSection(transformation);
  }

  private addMangaPanelStylingSection(): void {
    const sparkleNote = this.variant === 'y2k-sparkle' ? ' (with sparkle effects)' : '';
    const holographicNote = this.variant === 'y2k-sparkle' ? ' with holographic accents' : '';
    const sparkleTrails = this.variant === 'y2k-sparkle' ? ' (with sparkle trails)' : '';
    const sparkleOverlay = this.variant === 'y2k-sparkle' ? ' (optional, kawaii style with sparkle overlay)' : ' (optional, kawaii style)';
    
    this.addSection(`MANGA PANEL STYLING:
• Create a vertical manga panel layout with:
  - Vertical comic panel format (portrait orientation, 9:16 or similar aspect ratio)
  - Traditional manga panel borders (black lines, rounded corners optional)${holographicNote}
  - Panel gutters (white space between panels if multiple)
  - Manga-style speech bubbles if text is present${sparkleNote}
  - Dynamic panel composition with visual flow
  - Action lines or speed lines if movement is present${sparkleTrails}
  - Screen tones or halftone patterns for shading${sparkleOverlay}
  
  PANEL COMPOSITION:
  - Clear focal point (main character/subject)
  - Dynamic angles and perspectives (manga-style)
  - Proper use of negative space
  - Visual hierarchy guiding the eye
  - Manga-style paneling techniques (close-ups, wide shots, etc.)`);
  }

  private addAestheticSection(): void {
    const title = this.variant === 'y2k-sparkle' 
      ? 'Y2K KAWAII CHIBI MOE-MOE AESTHETIC (MAXIMUM SPARKLE):'
      : 'KAWAII CHIBI MOE-MOE AESTHETIC:';
    
    const aesthetic = StyleFactory.getAesthetic(this.variant);
    
    const extraDensity = this.variant === 'y2k-sparkle' ? ' - EXTRA DENSITY' : '';
    const enhanced = this.variant === 'y2k-sparkle' ? ' (enhanced)' : '';
    const maximumSparkle = this.variant === 'y2k-sparkle' ? ' (MAXIMUM SPARKLE)' : '';
    
    this.addSection(`${title}
• Visual style:
  - Chibi proportions: Large head (2-3 heads tall), small body
  - Extra large, sparkly eyes${maximumSparkle}
  - Soft, rounded features
  - Pastel color palette (pink, lavender, baby blue, mint green, peach)
  - Holographic gradient effects${enhanced}
  - ${this.variant === 'y2k-sparkle' ? 'EXTRA sparkles and glitter effects throughout (maximum density)' : 'Sparkles and glitter effects throughout'}
  - Soft shadows and gentle highlights
  - Cute decorative elements (stars, hearts, flowers, sparkles)${extraDensity}
  
• Moe-moe elements:
  - Maximum cuteness factor
  - Heart-melting expressions
  - Adorable poses and gestures
  - Soft, gentle color transitions
  - Ethereal glow effects${enhanced}
  - Kawaii accessories (bows, ribbons, frills)${this.variant === 'y2k-sparkle' ? ' with sparkle effects' : ''}
  ${this.variant === 'y2k-sparkle' ? '  - Holographic surfaces and materials' : ''}
  ${this.variant === 'nekomimi' ? '  - Nekomimi-specific cute elements (cat paw prints, whiskers, etc.)' : ''}`);
  }

  private addContentSection(): void {
    this.addSection(`CONTENT REQUIREMENTS:
• Maintain original content meaning and context
• Add #MEOWACC hashtag if appropriate
• Create engaging, shareable manga panel format
• High quality, professional appearance
• Optimized for vertical viewing (mobile-friendly)`);
  }

  private addOutputSection(): void {
    const variantName = this.getVariantName();
    const sparkleNote = this.variant === 'y2k-sparkle' ? '\n• Maximum sparkle effects throughout' : '';
    this.addSection(`OUTPUT REQUIREMENTS:
• Professional-grade vertical manga panel
• ${variantName} chibi anime cat girl style with moe-moe vibes
• Traditional manga panel aesthetics with modern ${this.variant === 'y2k-sparkle' ? 'Y2K' : 'kawaii'} twist${sparkleNote}
• Maximum cuteness and visual appeal
• #MEOWACC hashtag integrated naturally if applicable
• Ready for sharing on social media platforms`);
  }
}

