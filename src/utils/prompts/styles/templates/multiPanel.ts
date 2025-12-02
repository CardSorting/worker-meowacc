/**
 * Multi-Panel Meme Templates
 * Memes with multiple panels showing progression or comparison
 */

import type { MemeVariant } from '../../types.js';

export const MULTI_PANEL_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
  'expanding-brain': `EXPANDING BRAIN FORMAT:
• Multi-panel progression format
• 4 panels showing increasing levels of understanding
• Each panel: Brain getting larger or more complex
• Text: Each panel has text describing increasing sophistication
• Background: Simple, often dark or space-themed
• Composition: Vertical stack of panels, text in each panel
• Progression: Bottom (small brain) to top (big brain)`,

  'mocking-spongebob': `MOCKING SPONGEBOB FORMAT:
• Two-panel format
• Left panel: Normal text (capitalized normally)
• Right panel: Mocking text (alternating caps: MoCkInG)
• Character: Spongebob in both panels
• Text: Same text in both panels, different capitalization
• Background: Simple, often plain or minimal
• Composition: Side-by-side panels showing normal vs mocking
• Style: Mocking humor, alternating caps`,
} as const;

