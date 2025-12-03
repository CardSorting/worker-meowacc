/**
 * Infographic Layout Section Builder - Level 1
 * Creates layout sections for Level 1 (Children's Educational Poster) infographics
 */

import type { InfographicVariant } from '../../../../../types/prompts.js';

/**
 * Creates the layout section for Level 1 infographics
 */
export function createLevel1LayoutSection(variant: InfographicVariant): string {
  const sparkleNote = variant === 'y2k-sparkle' 
    ? 'Extra sparkles around important data points' 
    : 'Minimal sparkles as cute accents';

  return `LAYOUT & DESIGN (Children's Educational Poster):
• Style: Pastel colors (pink, blue, lavender, mint, peach, yellow), chibi characters with large heads, kawaii aesthetic
• Age-appropriate: 3rd-5th grade reading level, simple sentences (8-12 words max)
• Required sections: Title → Learning Objectives → Vocabulary → Main Content → Examples → Review → Summary

VISUAL STYLE:
• Bulletin board aesthetic: Paper texture, decorative borders, thumbtack decorations, rounded corners
• Typography: Clear, readable fonts (18-24pt equivalent), pastel text colors, bold headings
• Backgrounds: Soft gradients, subtle patterns (polka dots/stripes), white space for readability
• ${sparkleNote}
• Icons: Custom icons for data points (coins, clocks, people, etc.)
• Visual connectors: Arrows, lines, speech bubbles, numbered steps

CHARACTERS (2-4 chibi cat girls):
• Roles: Teacher (explains), Student (asks questions), Guide (points), Calculator (math), Artist (visuals)
• Style: Large heads (2-3x), big eyes (1/3 of face), simplified bodies, consistent appearance
• Actions: Pointing to data, holding charts, explaining in speech bubbles, celebrating numbers
• Expressions: Happy, curious, encouraging - always positive

DATA VISUALIZATION:
• Charts: Simple bar/pie/line charts with icons, large labels, clear titles, color-coded legends
• Visual metaphors: Growth (plants), Profits (happy characters/coins), Losses (sad characters)
• Number breakdowns: Compare to relatable concepts ("That's like 100 elephants!" with visuals)
• Callout boxes: "Fun Fact!", "Remember!", "Did You Know?", "Try This!" with pastel borders

CONTENT STRUCTURE:
• Title: Large, clear at top
• Learning Objectives: 3-5 goals with icons
• Vocabulary: Key terms with simple definitions and illustrations
• Main Content: Numbered sections, clear headings, visual examples for every concept
• Examples: "Let's See an Example" with step-by-step visuals
• Review: "Check Your Understanding" quiz/questions with answers
• Summary: "Remember These Key Points" with visual icons

HIERARCHY & FLOW:
• Visual hierarchy: Size, color, position to emphasize key data
• Reading flow: Top-to-bottom, left-to-right, Z-pattern scanning
• Section breaks: Cloud shapes, wavy lines, color changes between topics
• Grouping: Related information clustered together
• White space: Strategic spacing to prevent overwhelm`;
}
