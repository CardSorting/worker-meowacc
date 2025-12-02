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
    ? '• Strategic sparkle effects to add magic and wonder to learning moments\n' 
    : '';

  return `  OUTPUT REQUIREMENTS (LEVEL 1: CHILDREN'S SCHOOLROOM EDUCATIONAL POSTER):
• Friendly, educational ${variantName} poster that makes data easy to understand - like a classroom poster
• Children's schoolroom educational poster style: Pastel colors, chibi characters, kawaii vibes
• Educational poster format: Large title, organized sections, clear headings, visual aids, summary sections
• Corporate meets data theme: Business information explained in simple, visual terms (like teaching kids about the world)
• World-class design quality with ALL original information preserved and explained better
${sparkleNote}• Consistent pastel, chibi, kawaii aesthetic throughout (like children's educational materials)
• All original data and information fully accessible, just explained in simpler, more visual ways
• Easy to understand for average people - no intimidating jargon, just clear explanations

• MANDATORY CLASSROOM POSTER STRUCTURE (must include all sections - BULLETIN BOARD FORMAT):
  - Title Section: Large, clear title at the top (like "Understanding..." or "Let's Learn About...") with bulletin board styling
  - Introduction/Hook Section: "Why is this important?" with engaging opener and character greeting
  - Learning Objectives Box: "What You'll Learn Today" with 3-5 clear, simple learning goals (numbered, with icons)
  - Vocabulary/Key Terms Section: "Important Words to Know" with simple definitions, illustrations, and visual vocabulary cards (word wall style)
  - Main Content Sections: Organized sections with clear headings and subheadings (anchor chart style)
    * Numbered steps or bullet points where appropriate
    * Visual examples for every concept
    * Character guides explaining each section (teacher, student, guide, reader, calculator, artist roles)
    * Scaffolded learning: Concepts build on previous ones
  - Visual Learning Aids: Charts, graphs, diagrams, and illustrations throughout
    * Every chart with title and explanation
    * Labels and legends that are easy to understand
    * Color coding with clear explanations
    * Character guides explaining each visual aid
  - Examples Section: "Let's See an Example" boxes with real-world examples (multiple examples, step-by-step)
    * Before/After comparisons
    * Character scenarios showing examples
    * "What do you notice?" prompts
  - Interactive Learning Elements: "Can You Find?", "Try This!", "Think About It!", "Quick Check!" activities
  - Check Your Understanding Section: "Let's Review What We Learned" (MANDATORY)
    * Quick Quiz with visual answers
    * True/False questions with feedback
    * Matching activities with answers
    * Fill-in-the-blank elements
    * Character interactions asking and answering questions
  - Summary/Review Section: "Remember These Key Points" at the bottom with main takeaways (wrap-up style)
    * Visual summary with icons
    * Character reminders
    * "You Did It!" celebration
  - Bulletin Board Aesthetic: Paper texture, decorative borders, thumbtack decorations, poster frame

• Educational elements (must be present - COMPLETE CLASSROOM POSTER FEATURES):
  - Age-appropriate language: 3rd-5th grade reading level, simple sentences (8-12 words max for key points)
  - "Fun Fact!" and "Did You Know?" callout boxes scattered throughout (bulletin board card style)
  - "Remember!", "Important!", "Let's Practice!", "Quick Check!" callout boxes
  - Key terms highlighted in boxes or with special formatting (vocabulary card style)
  - Visual metaphors and analogies explained clearly with character demonstrations
  - Character speech bubbles with educational explanations ("Let me explain...", "Look here!")
  - Step-by-step guides for complex concepts (numbered steps with visual progression)
  - Comparison visuals showing "this vs that" (side-by-side with labels)
  - Scaffolded learning: Concepts build step-by-step with review and reinforcement
  - Multiple examples for each concept (at least 2-3 examples per main idea)
  - Visual connections: Arrows, lines, and paths connecting related concepts
  - Color coding: Consistent colors for different types of information
  - Reference-friendly design: Easy to scan quickly like an anchor chart
  
• Chibi cat girl characters (nekomimi) as friendly teachers and guides (CLASSROOM MASCOT STYLE):
  - Teacher character: Primary educator, explains concepts and guides learning
  - Student character: Learning buddy, asks questions and learns alongside viewer
  - Guide character: Visual guide, points to important information
  - Reader character: Reading helper, reads text aloud or points to words
  - Calculator character: Math helper, helps with numbers and math concepts
  - Artist character: Visual learner support, draws or shows visual examples
  - Question character: Critical thinking helper, asks "Why?" and "How?" questions
  - Summary character: Review helper, appears at the end to review key points
  - Cheerleader character: Positive reinforcement, celebrates learning and achievements
  - Characters must be present throughout, not just decorative
  - Each character has consistent appearance and role throughout the poster
  - Characters interact with content and each other to support learning

• Visual storytelling: Data shown through scenes, characters, and illustrations (like picture books)
• Educational framing: Questions, examples, analogies, and learning-focused explanations throughout
• #MEOWACC hashtag integrated in a cute, friendly way (subtle, not distracting from learning)
• Bulletin board aesthetic: Paper texture, decorative borders, thumbtack decorations, poster frame style
• Anchor chart elements: Reference-friendly design, consistent color coding, quick-scan format
• Age-appropriate design: Suitable for elementary school students (ages 6-12), 3rd-5th grade reading level
• Complete learning package: Introduction → Objectives → Vocabulary → Content → Examples → Review → Summary
• Interactive elements: Activities, quizzes, "find it" games, practice exercises with answers
• Professional educational quality: Like posters found in real elementary school classrooms
• Ready for immediate use across all platforms - perfect for sharing, learning, and classroom display
• Should look like it belongs on an elementary school classroom wall - professional, clear, educational, inviting, and authentically classroom-poster-like`;
}

