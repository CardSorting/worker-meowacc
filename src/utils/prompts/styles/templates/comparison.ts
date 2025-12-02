/**
 * Comparison Meme Templates
 * Memes that compare two or more options/situations
 */

import type { MemeVariant } from '../../types.js';

export const COMPARISON_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
  drake: `DRAKE POINTING FORMAT:
• Two-panel comparison format
• Left panel: Character pointing down (disapproving/rejecting)
• Right panel: Character pointing up (approving/accepting)
• Top text: Setup or first option (usually negative)
• Bottom text: Second option (usually positive/preferred)
• Character: Drake or similar character in pointing pose
• Background: Simple, often gradient or solid color
• Text placement: Top text above left panel, bottom text above right panel`,

  'distracted-boyfriend': `DISTRACTED BOYFRIEND FORMAT:
• Three-character format showing a situation
• Left: Boyfriend looking at attractive person (distracted)
• Center: Girlfriend looking at boyfriend (disappointed/angry)
• Right: Attractive person looking at viewer (confident)
• Text: Usually describes the situation or comparison
• Background: Simple, often outdoor or public setting
• Composition: Horizontal layout with clear character separation`,

  'drake-hotline': `DRAKE HOTLINE BLING FORMAT:
• Two-panel format with phone
• Left panel: Character rejecting phone call (pointing away)
• Right panel: Character accepting phone call (pointing toward)
• Character: Drake or similar in music video pose
• Background: Often colorful, music video aesthetic
• Text: Top and bottom text describing choices
• Composition: Similar to drake pointing but with phone context`,

  'evil-kermit': `EVIL KERMIT FORMAT:
• Two-panel format
• Left panel: Normal Kermit with good advice
• Right panel: Evil Kermit with bad advice
• Character: Kermit in both panels (normal vs evil)
• Text: Top text is good advice, bottom text is evil temptation
• Background: Simple, often plain or minimal
• Composition: Side-by-side panels showing good vs evil
• Style: Temptation humor, good vs evil contrast`,

  'social-awkward-awesome': `SOCIAL AWKWARD AWESOME FORMAT:
• Two-panel comparison format
• Left panel: Socially awkward situation or response
• Right panel: Socially awesome situation or response
• Character: Penguin or similar character in both panels
• Text: Top text describes awkwardness, bottom text describes awesomeness
• Background: Simple, often plain or minimal
• Composition: Side-by-side panels showing contrast
• Style: Social situation comparison humor`,

  'distracted-boyfriend-girl': `DISTRACTED BOYFRIEND GIRL FORMAT:
• Three-character format (female version)
• Left: Girlfriend looking at attractive person (distracted)
• Center: Boyfriend looking at girlfriend (disappointed/angry)
• Right: Attractive person looking at viewer (confident)
• Text: Usually describes the situation or comparison
• Background: Simple, often outdoor or public setting
• Composition: Horizontal layout with clear character separation
• Style: Gender-swapped distracted boyfriend format`,

  'drake-no': `DRAKE NO FORMAT:
• Single panel format
• Character: Drake rejecting or saying no
• Expression: Rejecting, disapproving, or saying no
• Background: Simple, often plain or minimal
• Text: "No" or rejection statement
• Composition: Character rejecting, text below
• Style: Rejection, disapproval humor`,

  'drake-yes': `DRAKE YES FORMAT:
• Single panel format
• Character: Drake approving or saying yes
• Expression: Approving, accepting, or saying yes
• Background: Simple, often plain or minimal
• Text: "Yes" or approval statement
• Composition: Character approving, text below
• Style: Approval, acceptance humor`,
} as const;

