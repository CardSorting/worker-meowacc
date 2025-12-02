/**
 * Manga Panel Mode Handler
 * Handles prompt generation for manga panel mode
 */

import { InfographicVariant } from '../../types/prompts.js';
import { MangaPanelConfig } from '../../types/prompts.js';
import { PromptFactory } from '../prompts/factory.js';
import { validatePromptMode } from './promptValidation.js';

/**
 * Generates manga panel-specific instructions based on configuration
 * Moved here to avoid circular dependencies
 */
const generateMangaPanelInstructions = (config: MangaPanelConfig): string => {
  let instructions = `\n\n═══════════════════════════════════════════════════════════════
MANGA PANEL CONFIGURATION (USER PREFERENCES)
═══════════════════════════════════════════════════════════════

PANEL STRUCTURE:
• Panel Count: ${config.panelCount} panel${config.panelCount > 1 ? 's' : ''}
• Layout Type: ${config.layout}
• Composition Style: ${config.composition}
• Mode: ${config.mode === 'automatic' ? 'Automatic (AI-optimized)' : 'Manual (User-customized)'}

LAYOUT-SPECIFIC INSTRUCTIONS:
`;

  // Layout-specific instructions
  if (config.layout === 'single') {
    instructions += `• Create a single, impactful manga panel
• Use the full vertical space effectively
• Focus on one key moment or scene
• Maximum visual impact in one panel\n`;
  } else if (config.layout === 'vertical-strip') {
    instructions += `• Create a vertical strip of ${config.panelCount} panels
• Panels should flow top to bottom
• Use clear visual connectors between panels
• Maintain consistent panel width
• Create narrative flow through the strip\n`;
  } else if (config.layout === 'grid') {
    instructions += `• Create a grid layout with ${config.panelCount} panels
• Arrange panels in a balanced grid (e.g., 2x2, 3x2)
• Ensure panels are evenly sized
• Use clear spacing between panels
• Create visual harmony across the grid\n`;
  } else if (config.layout === 'dynamic') {
    instructions += `• Create a dynamic layout with ${config.panelCount} panels
• Vary panel sizes for visual interest
• Use creative panel arrangements
• Emphasize important moments with larger panels
• Create visual rhythm and flow\n`;
  }

  // Composition instructions
  if (config.composition === 'close-up') {
    instructions += `\nCOMPOSITION STYLE: CLOSE-UP
• Focus on faces, expressions, and emotions
• Use tight framing for maximum impact
• Emphasize character details
• Create intimate, emotional moments\n`;
  } else if (config.composition === 'medium') {
    instructions += `\nCOMPOSITION STYLE: MEDIUM SHOT
• Show character from waist up or full body
• Include some background context
• Balance character and environment
• Good for action and interaction\n`;
  } else if (config.composition === 'wide') {
    instructions += `\nCOMPOSITION STYLE: WIDE SHOT
• Show full scene and environment
• Emphasize setting and context
• Include multiple elements
• Create atmosphere and world-building\n`;
  } else if (config.composition === 'mixed') {
    instructions += `\nCOMPOSITION STYLE: MIXED
• Vary shot types across panels
• Use close-ups for emotion, wide shots for context
• Create visual variety and interest
• Guide the eye through different perspectives\n`;
  }

  // Visual effects instructions
  if (config.speechBubbles) {
    instructions += `\nSPEECH BUBBLES: ENABLED
• Add manga-style speech bubbles for dialogue
• Use appropriate bubble shapes (round, cloud, jagged)
• Position bubbles to guide reading flow
• Make text readable and appropriately sized\n`;
  }

  if (config.actionLines) {
    instructions += `\nACTION LINES: ENABLED
• Add speed lines and action lines for movement
• Use dynamic line work to show motion
• Emphasize action and energy
• Create sense of movement and speed\n`;
  }

  if (config.screenTones) {
    instructions += `\nSCREEN TONES: ENABLED
• Add halftone patterns for shading and texture
• Use screen tones to create mood
• Apply tones strategically for depth
• Maintain kawaii aesthetic with tones\n`;
  }

  return instructions;
};

export interface MangaPanelHandlerOptions {
  variant?: InfographicVariant;
  customPrompt?: string;
  mangaPanelConfig?: MangaPanelConfig;
}

/**
 * Generates prompt for manga panel mode
 */
export const generateMangaPanelPrompt = (options: MangaPanelHandlerOptions): string => {
  const { variant, customPrompt, mangaPanelConfig: config } = options;
  const effectiveVariant = variant || config?.variant || 'kawaii';
  
  console.log('[mangaPanelHandler] Generating manga panel prompt');
  
  // Use PromptFactory for consistency
  const basePrompt = PromptFactory.createMangaPanelPrompt(effectiveVariant);
  
  // Add configuration-specific instructions if config is provided
  let enhancedPrompt = basePrompt;
  if (config) {
    const configInstructions = generateMangaPanelInstructions(config);
    enhancedPrompt = basePrompt + configInstructions;
  }
  
  // Create mode-specific requirements
  const panelCount = config?.panelCount || 1;
  const requirements = [
    `Create manga panel layout with ${panelCount} panel(s)`,
    'Use manga panel styling (panel borders, gutters, manga composition)',
    'Apply manga panel aesthetics (NOT infographics, NOT memes, NOT regular images)'
  ];
  
  // Wrap with mode markers
  const additionalInfo = {
    'PANELS': String(panelCount)
  };
  
  const header = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE A MANGA PANEL TRANSFORMATION 🎯
MODE: MANGA PANEL (NOT infographic, NOT meme, NOT standard image)
VARIANT: ${effectiveVariant.toUpperCase()}
PANELS: ${panelCount}
═══════════════════════════════════════════════════════════════

⚠️ IMPORTANT: This is MANGA PANEL MODE. You MUST:
${requirements.map(r => `• ${r}`).join('\n')}
• Follow ALL manga panel instructions below - they override any conflicting instructions

═══════════════════════════════════════════════════════════════\n\n`;
  
  const reinforcement = `\n\n═══════════════════════════════════════════════════════════════
REMINDER: YOU ARE IN MANGA PANEL MODE
• This must be a MANGA PANEL (comic panel layout with ${panelCount} panel(s))
• NOT an infographic, NOT a meme, NOT a regular image
• Follow manga panel design principles throughout
═══════════════════════════════════════════════════════════════\n\n`;
  
  const footer = `\n\n═══════════════════════════════════════════════════════════════
FINAL REMINDER: MANGA PANEL MODE
• Output MUST be a MANGA PANEL (comic panel layout)
• NOT an infographic, NOT a meme, NOT a regular image
• Follow manga panel design principles in your output
═══════════════════════════════════════════════════════════════`;
  
  let result: string;
  if (customPrompt && customPrompt.trim().length > 0) {
    result = `${header}${customPrompt.trim()}${reinforcement}${enhancedPrompt}${footer}`;
  } else {
    result = `${header}${enhancedPrompt}${footer}`;
  }
  
  validatePromptMode(result, 'manga-panel');
  return result;
};

