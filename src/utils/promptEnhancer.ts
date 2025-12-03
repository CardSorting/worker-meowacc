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
 * Defaults: nekomimi variant
 */
export const getInfographicPrompt = (variant: InfographicVariant = 'nekomimi'): string => {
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
  
  let instructions = `\nADAPTIVE LAYOUT (Auto-detected):
Type: ${layoutAnalysis.layoutType.toUpperCase()} | Complexity: ${layoutAnalysis.complexity.toUpperCase()} | Confidence: ${Math.round(layoutAnalysis.confidence * 100)}%
Structure: ${layoutAnalysis.recommendedStructure.flow}, ${layoutAnalysis.recommendedStructure.sections} sections

Recommendations:`;

  recommendations.forEach((rec, index) => {
    instructions += `\n${index + 1}. ${rec}`;
  });

  // Layout-specific requirements (simplified)
  const layoutRequirements: Record<string, string> = {
    'comparison': 'Visual separation between sides, contrasting colors, aligned elements, highlight differences',
    'timeline': 'Chronological progression, visual connectors, clear time markers, progressive visual weight',
    'process': 'Numbered steps, directional flow indicators, clear progression, group related steps',
    'hierarchical': 'Visual hierarchy (size/color/position), top level prominent, visual connectors, consistent styling',
    'statistical': 'Data visualization clarity, appropriate chart types, readable numbers, color coding, clear labels'
  };

  if (layoutRequirements[layoutAnalysis.layoutType]) {
    instructions += `\n\n${layoutAnalysis.layoutType.toUpperCase()} Requirements: ${layoutRequirements[layoutAnalysis.layoutType]}`;
  }

  if (layoutAnalysis.complexity === 'complex') {
    instructions += `\n\nComplexity Management: Clear section breaks, multi-column layout, strong hierarchy, strategic white space`;
  }

  return instructions;
};

/**
 * Gets the appropriate infographic prompt with adaptive layout instructions
 */
export const getAdaptiveInfographicPrompt = (
  variant: InfographicVariant = 'nekomimi',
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
  // Defaults: nekomimi variant, educational intensity (1)
  return generateInfographicPrompt({
    variant: variant || 'nekomimi',
    customPrompt,
    logContent,
    layoutAnalysis,
    intensity: intensity || 1,
  });
};

