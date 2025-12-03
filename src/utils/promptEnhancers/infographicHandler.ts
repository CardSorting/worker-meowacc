/**
 * Infographic Mode Handler
 * Handles prompt generation for infographic mode
 */

import { InfographicVariant, InfographicIntensity } from '../../types/prompts.js';
import { LayoutAnalysis, analyzeLayout, getLayoutRecommendations } from '../layoutAnalyzer.js';
import { PromptFactory } from '../prompts/factory.js';
import { validatePromptMode } from './promptValidation.js';

/**
 * Generates adaptive layout-specific instructions based on analysis
 */
const generateAdaptiveLayoutInstructions = (layoutAnalysis: LayoutAnalysis): string => {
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

export interface InfographicHandlerOptions {
  variant?: InfographicVariant;
  customPrompt?: string;
  logContent?: string;
  layoutAnalysis?: LayoutAnalysis;
  intensity?: InfographicIntensity;
}

/**
 * Generates prompt for infographic mode
 * Defaults: nekomimi variant, educational intensity (1)
 */
export const generateInfographicPrompt = (options: InfographicHandlerOptions): string => {
  const { variant = 'nekomimi', customPrompt, logContent, layoutAnalysis, intensity = 1 } = options;
  
  console.log('[infographicHandler] Generating infographic prompt, intensity:', intensity);
  
  // Perform layout analysis if not provided
  let analysis = layoutAnalysis;
  if (!analysis && (logContent || customPrompt)) {
    analysis = analyzeLayout(logContent, customPrompt);
  }
  
  // Use PromptFactory for consistency
  const basePrompt = PromptFactory.createInfographicPrompt(variant, intensity);
  let finalPrompt = basePrompt;
  
  // Add adaptive layout instructions if analysis is available
  if (analysis && analysis.confidence > 0.3) {
    const adaptiveInstructions = generateAdaptiveLayoutInstructions(analysis);
    finalPrompt = basePrompt + adaptiveInstructions;
  }
  
  // Single clear mode instruction at the start
  const modeHeader = `🎯 INFOGRAPHIC MODE (Variant: ${variant.toUpperCase()}, Level: ${intensity})
Create a professional infographic with structured information, charts, graphs, and visual hierarchy.
NOT a manga panel, meme, or regular image.\n\n`;
  
  if (customPrompt && customPrompt.trim().length > 0) {
    const result = `${modeHeader}${customPrompt.trim()}\n\n${finalPrompt}`;
    validatePromptMode(result, 'infographic');
    return result;
  }
  const result = `${modeHeader}${finalPrompt}`;
  validatePromptMode(result, 'infographic');
  return result;
};

