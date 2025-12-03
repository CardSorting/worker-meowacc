/**
 * Infographic Output Section Builder - Level 1
 * Creates output sections for Level 1 (Children's Educational Poster) infographics
 */

import type { InfographicVariant } from '../../../../../types/prompts.js';

/**
 * Gets the display name for a variant
 */
function getVariantName(variant: InfographicVariant): string {
  switch (variant) {
    case 'kawaii':
      return 'kawaii';
    case 'nekomimi':
      return 'nekomimi';
    case 'y2k-sparkle':
      return 'Y2K sparkle';
    default:
      return 'kawaii';
  }
}

/**
 * Creates the output section for Level 1 infographics
 */
export function createLevel1OutputSection(variant: InfographicVariant): string {
  const variantName = getVariantName(variant);
  const sparkleNote = variant === 'y2k-sparkle' 
    ? '• Strategic sparkle effects for magic and wonder\n' 
    : '';

  return `OUTPUT REQUIREMENTS (Children's Educational Poster):
• Friendly, educational ${variantName} poster that makes data easy to understand
• Children's schoolroom style: Pastel colors, chibi characters, kawaii vibes
• Educational poster format: Large title, organized sections, clear headings, visual aids
• World-class design quality with ALL original information preserved and explained better
${sparkleNote}• Consistent pastel, chibi, kawaii aesthetic throughout
• Easy to understand for average people - no intimidating jargon

MANDATORY STRUCTURE:
• Title Section: Large, clear title at top with bulletin board styling
• Introduction/Hook: "Why is this important?" with engaging opener
• Learning Objectives: "What You'll Learn Today" - 3-5 goals with icons
• Vocabulary/Key Terms: "Important Words to Know" with simple definitions and illustrations
• Main Content: Organized sections with headings, numbered steps, visual examples
• Visual Learning Aids: Charts, graphs, diagrams throughout with character guides
• Examples: "Let's See an Example" with step-by-step demonstrations
• Interactive Elements: "Can You Find?", "Try This!", "Think About It!" activities
• Review Section: "Check Your Understanding" - quiz with visual answers (MANDATORY)
• Summary: "Remember These Key Points" with main takeaways and icons
• Bulletin Board Aesthetic: Paper texture, decorative borders, thumbtack decorations

EDUCATIONAL ELEMENTS:
• Age-appropriate language: 3rd-5th grade reading level, simple sentences (8-12 words max)
• Callout boxes: "Fun Fact!", "Remember!", "Did You Know?", "Important!", "Let's Practice!"
• Character guides: 2-4 chibi cat girls as teachers/guides (Teacher, Student, Guide, Calculator, Artist roles)
• Visual storytelling: Data shown through scenes, characters, and illustrations
• Educational framing: Questions, examples, analogies, learning-focused explanations
• #MEOWACC hashtag integrated subtly
• Interactive elements: Activities, quizzes, "find it" games, practice exercises with answers
• Complete learning package: Introduction → Objectives → Vocabulary → Content → Examples → Review → Summary

FINAL QUALITY CHECK:
• Professional educational quality suitable for classroom display
• Ready for immediate use across all platforms (print/digital)
• Looks like it belongs on an elementary school classroom wall - professional, clear, educational, inviting`;
}
