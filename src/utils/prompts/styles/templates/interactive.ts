/**
 * Interactive Meme Templates
 * Memes that involve choices, buttons, or interactive elements
 */

import type { MemeVariant } from '../../types.js';

export const INTERACTIVE_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
  'two-buttons': `TWO BUTTONS FORMAT:
• Two-button choice format
• Two large buttons side by side
• Left button: First option (usually labeled)
• Right button: Second option (usually labeled)
• Character: Person looking conflicted or thinking
• Text: Usually describes the dilemma or choice
• Background: Simple, often solid color or minimal pattern
• Composition: Buttons prominent, character smaller or in corner`,

  'change-my-mind': `CHANGE MY MIND FORMAT:
• Single character at table format
• Character: Person sitting at table with confident expression
• Table: Simple table with sign or text
• Sign text: Controversial or opinionated statement
• Background: Simple, often plain or minimal
• Text: "Change my mind" or similar challenge
• Composition: Character and table centered, text prominent`,

  'y-u-no': `Y U NO FORMAT:
• Single character format with integrated text
• Character: Rage comic character with angry expression
• Expression: Angry, frustrated, or demanding
• Background: Simple, often plain or minimal
• Text: "Y U NO" followed by action or statement (integrated with character)
• Composition: Character prominent, text integrated
• Style: Rage comic aesthetic, broken English`,
} as const;

