/**
 * Meme Mode Handler
 * Handles prompt generation for meme mode
 */

import { PromptFactory } from '../prompts/factory.js';
import { MemeVariant } from '../prompts/types.js';
import { validatePromptMode } from './promptValidation.js';

export interface MemeHandlerOptions {
  customPrompt?: string;
  logContent?: string;
}

/**
 * Generates prompt for meme mode
 */
export const generateMemePrompt = (options: MemeHandlerOptions): string => {
  const { customPrompt, logContent } = options;
  
  console.log('[memeHandler] Generating meme prompt');
  
  // Use the factory to create meme prompt with content-aware variant selection
  const memePrompt = PromptFactory.createMemePrompt(
    MemeVariant.RANDOM, // Use random/automatic selection with content-aware intelligence
    logContent,
    customPrompt,
    true // Enable content-aware selection for automation
  );
  
  // Extract variant name from meme prompt for mode marker
  const variantMatch = memePrompt.match(/MEME MODE TRANSFORMATION[^\n]*\n[^\n]*?([A-Z][A-Z\s-]+)/);
  const variantName = variantMatch ? variantMatch[1].trim() : 'CLASSIC';
  
  // Create mode-specific requirements
  const requirements = [
    'Create a classic golden age meme format (2000s-2010s style)',
    'Use meme template structure and format',
    'Apply meme artstyle (NOT infographics, NOT manga panels, NOT regular images)'
  ];
  
  // Create mode header
  const header = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE A MEME TRANSFORMATION 🎯
MODE: MEME (NOT infographic, NOT manga panel, NOT standard image)
VARIANT: ${variantName}
═══════════════════════════════════════════════════════════════

⚠️ IMPORTANT: This is MEME MODE. You MUST:
${requirements.map(r => `• ${r}`).join('\n')}
• Follow ALL meme instructions below - they override any conflicting instructions

═══════════════════════════════════════════════════════════════\n\n`;
  
  const reinforcement = `\n\n═══════════════════════════════════════════════════════════════
REMINDER: YOU ARE IN MEME MODE
• This must be a MEME (classic meme format with template structure)
• NOT an infographic, NOT a manga panel, NOT a regular image
• Follow meme format and artstyle throughout
═══════════════════════════════════════════════════════════════\n\n`;
  
  const footer = `\n\n═══════════════════════════════════════════════════════════════
FINAL REMINDER: MEME MODE
• Output MUST be a MEME (classic meme format)
• NOT an infographic, NOT a manga panel, NOT a regular image
• Follow meme format and artstyle in your output
═══════════════════════════════════════════════════════════════`;
  
  let result: string;
  if (customPrompt && customPrompt.trim().length > 0) {
    result = `${header}${customPrompt.trim()}${reinforcement}${memePrompt}${footer}`;
  } else {
    result = `${header}${memePrompt}${footer}`;
  }
  
  validatePromptMode(result, 'meme');
  return result;
};

