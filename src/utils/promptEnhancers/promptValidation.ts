/**
 * Prompt Validation Utilities
 * Validates that prompts contain mode-specific indicators
 */

import { ModeType } from '../../types/prompts.js';

/**
 * Validates that a prompt contains mode-specific indicators
 * Used for debugging and ensuring mode is preserved
 */
export const validatePromptMode = (prompt: string, expectedMode: ModeType): boolean => {
  const modeIndicators = {
    'infographic': [
      'CRITICAL: YOU MUST CREATE AN INFOGRAPHIC TRANSFORMATION',
      'INFOGRAPHIC TRANSFORMATION',
      'INFOGRAPHIC MODE',
      'infographic',
      'INFOGRAPHIC'
    ],
    'manga-panel': [
      'CRITICAL: YOU MUST CREATE A MANGA PANEL TRANSFORMATION',
      'MANGA PANEL TRANSFORMATION',
      'MANGA PANEL MODE',
      'manga panel',
      'MANGA PANEL'
    ],
    'meme': [
      'CRITICAL: YOU MUST CREATE A MEME TRANSFORMATION',
      'MEME MODE TRANSFORMATION',
      'MEME TRANSFORMATION',
      'MEME MODE',
      'meme mode',
      'meme format'
    ],
    'standard': [
      'CRITICAL: YOU MUST CREATE A STANDARD TRANSFORMATION',
      'STANDARD TRANSFORMATION',
      'STANDARD MODE',
      'TRANSFORM THIS IMAGE',
      'social media',
      'regular image'
    ]
  };
  
  const indicators = modeIndicators[expectedMode] || [];
  const hasIndicator = indicators.some(indicator => 
    prompt.toUpperCase().includes(indicator.toUpperCase())
  );
  
  if (!hasIndicator) {
    console.error(`[validatePromptMode] ERROR: Prompt missing critical mode indicators for "${expectedMode}"!`);
    console.error(`[validatePromptMode] Prompt preview: ${prompt.substring(0, 500)}`);
  } else {
    console.log(`[validatePromptMode] ✓ Prompt validated - contains mode indicators for "${expectedMode}"`);
  }
  
  return hasIndicator;
};

/**
 * Gets mode keywords for validation
 */
export const getModeKeywords = (mode: ModeType): string[] => {
  const modeKeywords = {
    'infographic': [
      'CRITICAL: YOU MUST CREATE AN INFOGRAPHIC TRANSFORMATION',
      'INFOGRAPHIC TRANSFORMATION',
      'INFOGRAPHIC MODE',
      'INFOGRAPHIC'
    ],
    'manga-panel': [
      'CRITICAL: YOU MUST CREATE A MANGA PANEL TRANSFORMATION',
      'MANGA PANEL TRANSFORMATION',
      'MANGA PANEL MODE',
      'MANGA PANEL'
    ],
    'meme': [
      'CRITICAL: YOU MUST CREATE A MEME TRANSFORMATION',
      'MEME MODE TRANSFORMATION',
      'MEME TRANSFORMATION',
      'MEME MODE',
      'MEME'
    ],
    'standard': [
      'CRITICAL: YOU MUST CREATE A STANDARD TRANSFORMATION',
      'STANDARD TRANSFORMATION',
      'STANDARD MODE',
      'TRANSFORM THIS IMAGE'
    ]
  };
  
  return modeKeywords[mode] || [];
};

