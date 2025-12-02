/**
 * Mode Handler Helpers
 * Shared utilities for mode-specific prompt generation
 */

import { InfographicVariant } from '../../types/prompts.js';

/**
 * Creates a mode header with critical instructions
 */
export const createModeHeader = (
  mode: string,
  variant: string,
  additionalInfo?: Record<string, string>
): string => {
  const modeDisplay = mode.toUpperCase().replace(/-/g, ' ');
  const variantDisplay = variant.toUpperCase();
  
  let header = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE A ${modeDisplay} TRANSFORMATION 🎯
MODE: ${modeDisplay}`;
  
  if (variant) {
    header += `\nVARIANT: ${variantDisplay}`;
  }
  
  if (additionalInfo) {
    Object.entries(additionalInfo).forEach(([key, value]) => {
      header += `\n${key.toUpperCase()}: ${value}`;
    });
  }
  
  header += `\n═══════════════════════════════════════════════════════════════`;
  
  return header;
};

/**
 * Creates mode-specific requirements section
 */
export const createModeRequirements = (
  mode: string,
  requirements: string[]
): string => {
  const modeDisplay = mode.toUpperCase().replace(/-/g, ' ');
  
  let section = `\n\n⚠️ IMPORTANT: This is ${modeDisplay} MODE. You MUST:\n`;
  requirements.forEach(req => {
    section += `• ${req}\n`;
  });
  section += `• Follow ALL ${modeDisplay.toLowerCase()} instructions below - they override any conflicting instructions\n`;
  section += `\n═══════════════════════════════════════════════════════════════\n\n`;
  
  return section;
};

/**
 * Creates mode reinforcement section
 */
export const createModeReinforcement = (
  mode: string,
  description: string,
  exclusions: string[]
): string => {
  const modeDisplay = mode.toUpperCase().replace(/-/g, ' ');
  const exclusionText = exclusions.map(e => `NOT a ${e}`).join(', ');
  
  return `\n\n═══════════════════════════════════════════════════════════════
REMINDER: YOU ARE IN ${modeDisplay} MODE
• This must be ${description}
• ${exclusionText}
• Follow ${modeDisplay.toLowerCase()} design principles throughout
═══════════════════════════════════════════════════════════════\n\n`;
};

/**
 * Creates final mode reminder footer
 */
export const createModeFooter = (
  mode: string,
  description: string,
  exclusions: string[]
): string => {
  const modeDisplay = mode.toUpperCase().replace(/-/g, ' ');
  const exclusionText = exclusions.map(e => `NOT a ${e}`).join(', ');
  
  return `\n\n═══════════════════════════════════════════════════════════════
FINAL REMINDER: ${modeDisplay} MODE
• Output MUST be ${description}
• ${exclusionText}
• Follow ${modeDisplay.toLowerCase()} design principles in your output
═══════════════════════════════════════════════════════════════`;
};

/**
 * Wraps a prompt with mode markers
 */
export const wrapPromptWithModeMarkers = (
  basePrompt: string,
  mode: string,
  variant: string,
  customPrompt?: string,
  additionalInfo?: Record<string, string>
): string => {
  const modeDisplay = mode.toUpperCase().replace(/-/g, ' ');
  
  const header = createModeHeader(mode, variant, additionalInfo);
  const requirements = createModeRequirements(mode, [
    `Create a ${modeDisplay.toLowerCase()} layout`,
    `Use ${modeDisplay.toLowerCase()} design elements`,
    `Apply ${modeDisplay.toLowerCase()} styling`
  ]);
  
  const exclusions = mode === 'infographic' 
    ? ['manga panel', 'meme', 'regular image']
    : mode === 'manga-panel'
    ? ['infographic', 'meme', 'regular image']
    : mode === 'meme'
    ? ['infographic', 'manga panel', 'regular image']
    : ['infographic', 'manga panel', 'meme'];
  
  const reinforcement = createModeReinforcement(
    mode,
    `a ${modeDisplay.toLowerCase()}`,
    exclusions
  );
  
  const footer = createModeFooter(
    mode,
    `a ${modeDisplay.toLowerCase()}`,
    exclusions
  );
  
  if (customPrompt && customPrompt.trim().length > 0) {
    return `${header}${requirements}${customPrompt.trim()}${reinforcement}${basePrompt}${footer}`;
  }
  
  return `${header}${requirements}${basePrompt}${footer}`;
};

