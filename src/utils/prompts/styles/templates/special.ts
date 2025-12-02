/**
 * Special Meme Templates
 * Generic, classic, and random meme formats
 */

import type { MemeVariant } from '../../types.js';

export const SPECIAL_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
  classic: `CLASSIC MEME FORMAT:
• Generic classic meme format
• Flexible composition based on content
• Impact font text
• High contrast colors
• Simple, clear layout
• Top and/or bottom text
• Character or subject centered
• Background: Simple, uncluttered`,

  random: `RANDOM MEME FORMAT:
• Randomly selected from all available meme formats
• System will choose appropriate template based on content
• Follows classic golden era meme aesthetic
• Impact font text
• High contrast colors
• Simple, clear layout
• Template structure matches selected format`,
} as const;

