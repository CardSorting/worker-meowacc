/**
 * Prompt Enhancement Utility
 * Simplified to only support infographic mode
 */

import {
  INFOGRAPHIC_KAWAII_PROMPT,
  INFOGRAPHIC_NEKOMIMI_PROMPT,
  INFOGRAPHIC_Y2K_SPARKLE_PROMPT,
} from './promptTemplates.js';
import { InfographicVariant, InfographicIntensity } from '../types/prompts.js';
import { analyzeLayout, getLayoutRecommendations, LayoutAnalysis } from './layoutAnalyzer.js';
import { PromptFactory } from './prompts/factory.js';
import { generateInfographicPrompt } from './promptEnhancers/infographicHandler.js';

export interface PromptEnhancementOptions {
  customPrompt?: string;
  logContent?: string;
  variant?: InfographicVariant;
  layoutAnalysis?: LayoutAnalysis;
  intensity?: InfographicIntensity;
}

// Legacy functions removed - only infographic mode supported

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

// Manga panel functions removed - only infographic mode supported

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

/**
 * Main function to enhance prompts - only infographic mode supported
 */
export const enhancePrompt = (options: PromptEnhancementOptions): string => {
  const { customPrompt, logContent, variant, layoutAnalysis, intensity } = options;
  
  // Always use infographic mode
  return generateInfographicPrompt({
    variant: variant || 'kawaii',
    customPrompt,
    logContent,
    layoutAnalysis,
    intensity: intensity || 1,
  });
};

