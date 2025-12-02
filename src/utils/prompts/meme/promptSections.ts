/**
 * Meme Prompt Sections
 * Reusable prompt sections for meme mode
 */

/**
 * Standard meme header section
 */
export function createMemeHeader(
  variantName: string,
  isRandom: boolean,
  randomNote?: string
): string {
  const variantText = variantName ? ` - ${variantName}` : '';
  const randomNoteText = randomNote || (isRandom ? ' (Randomly Selected Format)' : '');
  
  return `Transform this image into a classic golden age era meme (2000s-2010s) with anime cat girl transformation, using iconic meme templates and artstyle${variantText}${randomNoteText}.

═══════════════════════════════════════════════════════════════
MEME MODE TRANSFORMATION - CLASSIC GOLDEN AGE MEME STYLE${variantText.toUpperCase()}${randomNoteText.toUpperCase()}
═══════════════════════════════════════════════════════════════`;
}

/**
 * Standard meme content requirements section
 */
export function createMemeContentSection(variantName?: string): string {
  const variantNote = variantName
    ? `• Follow the ${variantName} template structure precisely`
    : '';
  
  return `CONTENT REQUIREMENTS:
• Maintain original content meaning and context
• Add #MEOWACC hashtag if appropriate (subtle, not interfering with meme text)
• Create engaging, shareable meme format
• High quality, professional appearance
• Optimized for social media sharing (square or 4:3 aspect ratio)
${variantNote}`;
}

/**
 * Standard meme text generation section
 */
export function createMemeTextSection(textGuidance?: string): string {
  return `MEME TEXT GENERATION (IF APPLICABLE):
• Generate appropriate meme text based on image content:
  - Top text: Setup or context (if needed)
  - Bottom text: Punchline or main message (if needed)
  - Keep text short, punchy, and meme-worthy
  - Use classic meme language and humor style
  - Text should enhance the image, not distract from it
${textGuidance || ''}`;
}

/**
 * Standard meme output requirements section
 */
export function createMemeOutputSection(variantName?: string, isRandom?: boolean): string {
  const variantNote = variantName
    ? `\n• ${variantName} template structure clearly recognizable`
    : '';
  
  const randomNote = isRandom
    ? `\n• Randomly selected from 87 golden era meme formats`
    : '';
  
  return `OUTPUT REQUIREMENTS:
• Professional-grade classic golden age meme
• Anime cat girl transformation with kawaii aesthetic
• Classic meme artstyle (2000s-2010s era)
• Bold, readable Impact font text with proper styling
• High contrast, vibrant colors
• Simple, clear composition${variantNote}${randomNote}
• #MEOWACC hashtag integrated naturally if applicable
• Ready for viral sharing on social media platforms
• Authentic classic meme aesthetic with modern anime cat girl twist`;
}

/**
 * Meme template section
 */
export function createMemeTemplateSection(template: string, variantName: string): string {
  return `SPECIFIC MEME TEMPLATE - ${variantName.toUpperCase()}:
${template}

IMPORTANT: Apply this specific meme template structure while maintaining the anime cat girl transformation. The template structure should be clearly recognizable while all characters are transformed into anime cat girls (nekomimi) style.`;
}

