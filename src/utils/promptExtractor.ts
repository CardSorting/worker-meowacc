/**
 * Prompt Extraction Utility
 * Extracts transformation prompts from analysis responses
 */

const PROMPT_MARKERS = [
  '---FINAL_PROMPT---',
  'FINAL_PROMPT---',
  'FINAL_PROMPT:',
  '### Phase 4:',
  'PHASE 4:',
] as const;

const INSTRUCTION_KEYWORDS = [
  'transform',
  'preserve',
  'apply',
  'create',
] as const;

const ANALYSIS_KEYWORDS = [
  'Phase',
  'Classification',
  'Analysis',
] as const;

/**
 * Extracts the final prompt from a structured analysis response
 */
export const extractPromptFromResponse = (fullResponse: string): string => {
  // Try to find prompt using markers
  for (const marker of PROMPT_MARKERS) {
    const parts = fullResponse.split(marker);
    if (parts.length > 1) {
      let extractedPrompt = parts[1].trim();
      // Clean up any remaining phase headers or section markers
      extractedPrompt = cleanExtractedPrompt(extractedPrompt);
      if (extractedPrompt.length > 0) {
        return extractedPrompt;
      }
    }
  }
  
  // If no marker found, try to extract the last substantial paragraph
  return extractPromptFallback(fullResponse);
};

/**
 * Cleans extracted prompt by removing analysis markers
 */
const cleanExtractedPrompt = (prompt: string): string => {
  return prompt
    .replace(/^###\s+Phase\s+\d+:.*$/gm, '')
    .replace(/^═══════════════════════════════════════════════════════════════$/gm, '')
    .replace(/^PHASE\s+\d+:.*$/gmi, '')
    .trim();
};

/**
 * Fallback extraction when no markers are found
 */
const extractPromptFallback = (fullResponse: string): string => {
  const lines = fullResponse.split('\n');
  
  // Find the last section that looks like instructions
  let lastInstructionStart = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.length > 50 && 
        INSTRUCTION_KEYWORDS.some(keyword => line.toLowerCase().includes(keyword))) {
      lastInstructionStart = i;
      break;
    }
  }
  
  if (lastInstructionStart >= 0) {
    return lines.slice(lastInstructionStart).join('\n').trim();
  }
  
  // Final fallback: get last relevant lines
  const relevantLines = lines.filter(line => {
    const trimmed = line.trim();
    return trimmed.length > 20 && 
           !ANALYSIS_KEYWORDS.some(keyword => trimmed.includes(keyword));
  });
  
  return relevantLines.slice(-5).join('\n').trim() || fullResponse.slice(-300);
};

