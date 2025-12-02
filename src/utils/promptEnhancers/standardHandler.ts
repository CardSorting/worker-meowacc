/**
 * Standard Mode Handler
 * Handles prompt generation for standard mode
 */

import { detectSocialMediaFromLog, detectSocialMediaFromPrompt } from '../socialMediaDetector.js';
import { PromptFactory } from '../prompts/factory.js';
import { enhanceCustomPrompt } from '../promptEnhancer.js';
import { validatePromptMode } from './promptValidation.js';

export interface StandardHandlerOptions {
  customPrompt?: string;
  logContent?: string;
  isSocialMediaPost?: boolean;
}

/**
 * Generates prompt for standard mode
 */
export const generateStandardPrompt = (options: StandardHandlerOptions): string => {
  const { customPrompt, logContent, isSocialMediaPost: explicitIsSocialMedia } = options;
  
  console.log('[standardHandler] Generating standard prompt');
  
  // Determine if this is a social media post
  let isSocialMediaPost = explicitIsSocialMedia;
  
  if (isSocialMediaPost === undefined) {
    if (logContent) {
      const detection = detectSocialMediaFromLog(logContent);
      isSocialMediaPost = detection.isSocialMedia;
    } else if (customPrompt) {
      isSocialMediaPost = detectSocialMediaFromPrompt(customPrompt);
    } else {
      isSocialMediaPost = false;
    }
  }
  
  // Create mode-specific requirements
  const requirements = isSocialMediaPost
    ? [
        'Preserve social media post structure and transform embedded images',
        'Use standard transformation approach (NOT infographics, NOT manga panels, NOT memes)'
      ]
    : [
        'Transform to anime cat girl style and create social media post frame',
        'Use standard transformation approach (NOT infographics, NOT manga panels, NOT memes)'
      ];
  
  // Create mode header
  const header = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE A STANDARD TRANSFORMATION 🎯
MODE: STANDARD (NOT infographic, NOT manga panel, NOT meme)
TYPE: ${isSocialMediaPost ? 'SOCIAL MEDIA POST' : 'REGULAR IMAGE'}
═══════════════════════════════════════════════════════════════

⚠️ IMPORTANT: This is STANDARD MODE. You MUST:
${requirements.map(r => `• ${r}`).join('\n')}
• Follow ALL standard mode instructions below - they override any conflicting instructions

═══════════════════════════════════════════════════════════════\n\n`;
  
  // Use PromptFactory for standard mode
  if (!customPrompt || customPrompt.trim().length === 0) {
    const defaultPrompt = isSocialMediaPost 
      ? PromptFactory.createSocialMediaPrompt(true)
      : PromptFactory.createRegularImagePrompt();
    const result = `${header}${defaultPrompt}`;
    validatePromptMode(result, 'standard');
    return result;
  }
  
  // Enhance custom prompt
  const enhancedCustom = enhanceCustomPrompt(customPrompt.trim(), isSocialMediaPost);
  const result = `${header}${enhancedCustom}`;
  validatePromptMode(result, 'standard');
  return result;
};

