/**
 * Situational Meme Templates
 * Memes that show a character in a specific situation or context
 */

import type { MemeVariant } from '../../types.js';

export const SITUATIONAL_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
  'this-is-fine': `THIS IS FINE FORMAT:
• Single character in situation format
• Character: Dog or character in room with fire
• Expression: Calm, accepting, or resigned
• Situation: Room on fire or chaotic situation
• Text: "This is fine" or similar acceptance phrase
• Background: Fire or chaotic environment
• Composition: Character centered, situation visible, text prominent`,
} as const;

