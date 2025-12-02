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
 * Moved here to avoid circular dependencies
 */
const generateAdaptiveLayoutInstructions = (layoutAnalysis: LayoutAnalysis): string => {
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

export interface InfographicHandlerOptions {
  variant?: InfographicVariant;
  customPrompt?: string;
  logContent?: string;
  layoutAnalysis?: LayoutAnalysis;
  intensity?: InfographicIntensity;
}

/**
 * Generates prompt for infographic mode
 */
export const generateInfographicPrompt = (options: InfographicHandlerOptions): string => {
  const { variant = 'kawaii', customPrompt, logContent, layoutAnalysis, intensity = 1 } = options;
  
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
  
  // CRITICAL: Mode instructions must be FIRST and MOST PROMINENT
  const modeHeader = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE AN INFOGRAPHIC TRANSFORMATION 🎯
MODE: INFOGRAPHIC (NOT manga panel, NOT meme, NOT standard image)
VARIANT: ${variant.toUpperCase()}
═══════════════════════════════════════════════════════════════

⚠️ IMPORTANT: This is INFOGRAPHIC MODE. You MUST:
• Create a professional infographic layout with structured information
• Use infographic design elements (charts, graphs, sections, visual hierarchy)
• Apply infographic styling (not manga panels, not memes, not regular images)
• Follow ALL infographic instructions below - they override any conflicting instructions

═══════════════════════════════════════════════════════════════\n\n`;
  
  // Add mode reinforcement in the middle
  const modeReinforcement = `\n\n═══════════════════════════════════════════════════════════════
REMINDER: YOU ARE IN INFOGRAPHIC MODE
• This must be an INFOGRAPHIC (structured information layout)
• NOT a manga panel, NOT a meme, NOT a regular image
• Follow infographic design principles throughout
═══════════════════════════════════════════════════════════════\n\n`;
  
  // Add final mode reinforcement at the end
  const modeFooter = `\n\n═══════════════════════════════════════════════════════════════
FINAL REMINDER: INFOGRAPHIC MODE
• Output MUST be an INFOGRAPHIC (structured information layout)
• NOT a manga panel, NOT a meme, NOT a regular image
• Follow infographic design principles in your output
═══════════════════════════════════════════════════════════════`;
  
  if (customPrompt && customPrompt.trim().length > 0) {
    // Custom prompt goes AFTER mode header but BEFORE main instructions
    const result = `${modeHeader}${customPrompt.trim()}${modeReinforcement}${finalPrompt}${modeFooter}`;
    validatePromptMode(result, 'infographic');
    return result;
  }
  const result = `${modeHeader}${finalPrompt}${modeFooter}`;
  validatePromptMode(result, 'infographic');
  return result;
};

