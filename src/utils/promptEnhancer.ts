/**
 * Prompt Enhancement Utility
 * Enhances prompts based on context and image type
 */

import { detectSocialMediaFromPrompt, detectSocialMediaFromLog } from './socialMediaDetector.js';
import {
  SOCIAL_MEDIA_PRESERVATION_PROMPT,
  REGULAR_IMAGE_ENHANCEMENT_PROMPT,
  SOCIAL_MEDIA_DEFAULT_PROMPT,
  REGULAR_IMAGE_DEFAULT_PROMPT,
  SOCIAL_MEDIA_ENHANCEMENT_NOTE,
  REGULAR_IMAGE_ENHANCEMENT_NOTE,
  INFOGRAPHIC_KAWAII_PROMPT,
  INFOGRAPHIC_NEKOMIMI_PROMPT,
  INFOGRAPHIC_Y2K_SPARKLE_PROMPT,
  MANGA_PANEL_KAWAII_PROMPT,
  MANGA_PANEL_NEKOMIMI_PROMPT,
  MANGA_PANEL_Y2K_SPARKLE_PROMPT,
  MEME_MODE_PROMPT,
} from './promptTemplates.js';
import { ModeType, InfographicVariant, InfographicIntensity } from '../types/prompts.js';
import { analyzeLayout, getLayoutRecommendations, LayoutAnalysis } from './layoutAnalyzer.js';
import { MangaPanelConfig } from '../types/prompts.js';
import { PromptFactory } from './prompts/factory.js';
import { MemeVariant } from './prompts/types.js';
import {
  generateInfographicPrompt,
  generateMangaPanelPrompt,
  generateMemePrompt,
  generateStandardPrompt,
} from './promptEnhancers/index.js';

export interface PromptEnhancementOptions {
  customPrompt?: string;
  logContent?: string;
  isSocialMediaPost?: boolean;
  mode?: ModeType;
  variant?: InfographicVariant;
  layoutAnalysis?: LayoutAnalysis;
  mangaPanelConfig?: MangaPanelConfig;
  intensity?: InfographicIntensity;
}

/**
 * Enhances a prompt for social media post transformation
 */
export const enhanceSocialMediaPrompt = (basePrompt: string): string => {
  return `${basePrompt}

${SOCIAL_MEDIA_PRESERVATION_PROMPT}`;
};

/**
 * Enhances a prompt for regular image transformation
 */
export const enhanceRegularImagePrompt = (basePrompt: string): string => {
  return `${basePrompt}

${REGULAR_IMAGE_ENHANCEMENT_PROMPT}`;
};

/**
 * Gets the appropriate default prompt based on image type
 */
export const getDefaultPrompt = (isSocialMediaPost: boolean): string => {
  return isSocialMediaPost 
    ? SOCIAL_MEDIA_DEFAULT_PROMPT 
    : REGULAR_IMAGE_DEFAULT_PROMPT;
};

/**
 * Enhances a custom prompt with appropriate context
 */
export const enhanceCustomPrompt = (
  customPrompt: string,
  isSocialMediaPost: boolean
): string => {
  const promptLower = customPrompt.toLowerCase();
  
  const hasPreservation = promptLower.includes('preserve') || 
                         promptLower.includes('maintain') ||
                         promptLower.includes('keep');
  const hasTransformation = promptLower.includes('transform') ||
                           promptLower.includes('convert') ||
                           promptLower.includes('change');
  
  if (isSocialMediaPost && !hasPreservation) {
    return `${customPrompt}${SOCIAL_MEDIA_ENHANCEMENT_NOTE}`;
  }
  
  if (!isSocialMediaPost && !hasTransformation) {
    return `${customPrompt}${REGULAR_IMAGE_ENHANCEMENT_NOTE}`;
  }
  
  return customPrompt;
};

/**
 * Gets the appropriate infographic prompt based on variant
 */
export const getInfographicPrompt = (variant: InfographicVariant = 'kawaii'): string => {
  switch (variant) {
    case 'kawaii':
      return INFOGRAPHIC_KAWAII_PROMPT;
    case 'nekomimi':
      return INFOGRAPHIC_NEKOMIMI_PROMPT;
    case 'y2k-sparkle':
      return INFOGRAPHIC_Y2K_SPARKLE_PROMPT;
    default:
      return INFOGRAPHIC_KAWAII_PROMPT;
  }
};

/**
 * Gets the appropriate manga panel prompt based on variant
 */
export const getMangaPanelPrompt = (variant: InfographicVariant = 'kawaii'): string => {
  switch (variant) {
    case 'kawaii':
      return MANGA_PANEL_KAWAII_PROMPT;
    case 'nekomimi':
      return MANGA_PANEL_NEKOMIMI_PROMPT;
    case 'y2k-sparkle':
      return MANGA_PANEL_Y2K_SPARKLE_PROMPT;
    default:
      return MANGA_PANEL_KAWAII_PROMPT;
  }
};

/**
 * Generates manga panel-specific instructions based on configuration
 */
export const generateMangaPanelInstructions = (config: MangaPanelConfig): string => {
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

/**
 * Generates adaptive layout-specific instructions based on analysis
 */
export const generateAdaptiveLayoutInstructions = (layoutAnalysis: LayoutAnalysis): string => {
  const recommendations = getLayoutRecommendations(layoutAnalysis);
  
  let instructions = `\n\n═══════════════════════════════════════════════════════════════
ADAPTIVE LAYOUT OPTIMIZATION (AUTO-DETECTED)
═══════════════════════════════════════════════════════════════

DETECTED LAYOUT TYPE: ${layoutAnalysis.layoutType.toUpperCase()}
COMPLEXITY LEVEL: ${layoutAnalysis.complexity.toUpperCase()}
CONFIDENCE: ${Math.round(layoutAnalysis.confidence * 100)}%

RECOMMENDED STRUCTURE:
• Layout Flow: ${layoutAnalysis.recommendedStructure.flow}
• Number of Sections: ${layoutAnalysis.recommendedStructure.sections}
• Emphasis: ${layoutAnalysis.recommendedStructure.emphasis}
• Detected Elements: ${Object.entries(layoutAnalysis.detectedElements)
    .filter(([_, val]) => typeof val === 'boolean' ? val : val > 0)
    .map(([key, val]) => `${key}${typeof val === 'number' ? ` (${val})` : ''}`)
    .join(', ') || 'none'}

LAYOUT-SPECIFIC INSTRUCTIONS:
`;

  recommendations.forEach((rec, index) => {
    instructions += `${index + 1}. ${rec}\n`;
  });

  // Add layout-specific enhancements
  if (layoutAnalysis.layoutType === 'comparison') {
    instructions += `\nCOMPARISON LAYOUT REQUIREMENTS:
• Create clear visual separation between compared elements
• Use contrasting colors or backgrounds for each side
• Align similar elements for easy comparison
• Highlight key differences with visual emphasis (color, size, icons)
• Maintain visual balance between both sides`;
  } else if (layoutAnalysis.layoutType === 'timeline') {
    instructions += `\nTIMELINE LAYOUT REQUIREMENTS:
• Create clear chronological progression (left-to-right or top-to-bottom)
• Use visual connectors (lines, arrows) between timeline points
• Add clear markers for each time point (numbers, dates, icons)
• Ensure consistent spacing between timeline elements
• Use progressive visual weight (earlier = lighter, later = bolder)`;
  } else if (layoutAnalysis.layoutType === 'process') {
    instructions += `\nPROCESS LAYOUT REQUIREMENTS:
• Number each step clearly (1, 2, 3... or use icons)
• Use directional flow indicators (arrows, lines, paths)
• Create clear visual progression from start to finish
• Group related steps visually
• Highlight decision points or branching paths if present`;
  } else if (layoutAnalysis.layoutType === 'hierarchical') {
    instructions += `\nHIERARCHICAL LAYOUT REQUIREMENTS:
• Use clear visual hierarchy (size, color, position)
• Top level should be most prominent
• Use visual connectors to show relationships
• Group related items at same level
• Use consistent styling for each hierarchy level`;
  } else if (layoutAnalysis.layoutType === 'statistical') {
    instructions += `\nSTATISTICAL LAYOUT REQUIREMENTS:
• Prioritize data visualization clarity
• Use appropriate chart types for data (bar, pie, line, etc.)
• Ensure numbers are clearly readable
• Use color coding consistently for categories
• Add clear labels and legends`;
  }

  if (layoutAnalysis.complexity === 'complex') {
    instructions += `\n\nCOMPLEXITY MANAGEMENT:
• Use clear section breaks with visual separators
• Consider multi-column layout for better organization
• Implement strong visual hierarchy to guide the eye
• Use white space strategically to prevent overwhelm
• Group related information visually`;
  }

  return instructions;
};

/**
 * Gets the appropriate infographic prompt with adaptive layout instructions
 */
export const getAdaptiveInfographicPrompt = (
  variant: InfographicVariant = 'kawaii',
  layoutAnalysis?: LayoutAnalysis
): string => {
  const basePrompt = getInfographicPrompt(variant);
  
  if (layoutAnalysis && layoutAnalysis.confidence > 0.3) {
    const adaptiveInstructions = generateAdaptiveLayoutInstructions(layoutAnalysis);
    return basePrompt + adaptiveInstructions;
  }
  
  return basePrompt;
};

// Re-export validation utilities for backward compatibility
export { validatePromptMode, getModeKeywords } from './promptEnhancers/promptValidation.js';

/**
 * Main function to enhance prompts based on context
 */
export const enhancePrompt = (options: PromptEnhancementOptions): string => {
  const { customPrompt, logContent, isSocialMediaPost: explicitIsSocialMedia, mode, variant, layoutAnalysis } = options;
  
  // Log mode for debugging
  console.log('[enhancePrompt] Mode:', mode, 'Variant:', variant, 'Has customPrompt:', !!customPrompt, 'Has logContent:', !!logContent);
  
  // Validate mode - if undefined or invalid, default to standard
  const validMode: ModeType = (mode && ['standard', 'infographic', 'manga-panel', 'meme'].includes(mode)) 
    ? mode 
    : 'standard';
  
  if (mode !== validMode) {
    console.warn(`[enhancePrompt] Invalid mode "${mode}", using "${validMode}" instead`);
  }
  
  // If infographic mode is selected, delegate to infographic handler
  if (validMode === 'infographic') {
    console.log('[enhancePrompt] Using infographic mode, intensity:', options.intensity);
    return generateInfographicPrompt({
      variant: variant || 'kawaii',
      customPrompt,
      logContent,
      layoutAnalysis,
      intensity: options.intensity,
    });
  }
  
  // If manga panel mode is selected, delegate to manga panel handler
  if (validMode === 'manga-panel') {
    console.log('[enhancePrompt] Using manga-panel mode');
    return generateMangaPanelPrompt({
      variant,
      customPrompt,
      mangaPanelConfig: options.mangaPanelConfig,
    });
  }
  
  // If meme mode is selected, delegate to meme handler
  if (validMode === 'meme') {
    console.log('[enhancePrompt] Using meme mode');
    return generateMemePrompt({
      customPrompt,
      logContent,
    });
  }
  
  // Standard mode or fallback - delegate to standard handler
  console.log('[enhancePrompt] Using standard mode (or fallback)');
  return generateStandardPrompt({
    customPrompt,
    logContent,
    isSocialMediaPost: explicitIsSocialMedia,
  });
};

