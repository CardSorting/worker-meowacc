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
    ? 'Extra sparkles used strategically to add magic and wonder - sparkles around important data points and learning moments' 
    : 'Minimal sparkles used as cute accents - sparkles near characters, key numbers, and educational highlights';

  return `  INFOGRAPHIC LAYOUT & DESIGN (LEVEL 1: CHILDREN'S SCHOOLROOM EDUCATIONAL POSTER):
• CRITICAL: Transform this into a CHILDREN'S SCHOOLROOM EDUCATIONAL POSTER that makes data easy to understand for average people
• Create a friendly, educational infographic that explains corporate/business data like a poster you'd hang on a classroom wall
• Style: Pastel colors, chibi characters, kawaii vibes - exactly like educational posters found in elementary school classrooms
• Educational poster format: Large, clear, colorful, with learning-focused design elements
• Corporate meets data theme: Business information presented in a way that makes sense for everyday people, like teaching kids about the world
• MUST INCLUDE traditional classroom poster elements:
  - Learning Objectives section: "What You'll Learn Today" or "Learning Goals" at the top
  - Vocabulary/Key Terms section: Important words defined in simple language
  - Main Content sections: Organized, numbered, with clear headings
  - Visual Examples: Every concept illustrated with characters or icons
  - Review/Summary section: "Remember These Key Points" or "What We Learned" at the bottom
  - Quiz/Check Your Understanding: Optional questions or "Can you find?" activities
  
  CHILDREN'S SCHOOLROOM EDUCATIONAL POSTER AESTHETIC:
  - Pastel color palette: Soft pink, baby blue, lavender, mint green, peach, butter yellow (like classroom posters)
  - Chibi character style: Cute, simplified characters with large heads and expressive faces (like children's book illustrations)
  - Kawaii vibes: Everything should be cute, friendly, and approachable (like educational materials for kids)
  - Educational poster format: Large format, clear sections, bold headings, like posters in elementary school classrooms
  - Learning-focused design: 
    * Clear title at the top (like "Let's Learn About..." or "Understanding...")
    * Numbered sections or steps (like "Step 1:", "Step 2:")
    * Key facts highlighted in boxes or callouts
    * Fun facts or "Did you know?" sections
    * Visual learning aids throughout
  - Friendly and welcoming: No intimidating corporate jargon, just clear, simple explanations
  - Age-appropriate language: Use simple words that elementary school students (ages 6-12) can understand
    * Avoid complex vocabulary - use everyday words
    * Short sentences (8-12 words max for key points)
    * Simple sentence structure
    * Clear, direct language
    * Reading level: Aim for 3rd-5th grade reading level (simple but not condescending)
  - Classroom poster elements (BULLETIN BOARD STYLE):
    * Border decorations (stars, hearts, educational icons, bulletin board borders)
    * Section headers with cute illustrations (like anchor chart headers)
    * Visual separators between topics (decorative borders, colored lines)
    * Large, readable text suitable for classroom viewing (at least 18-24pt equivalent)
    * Colorful backgrounds that don't distract from content
    * Paper-like texture or bulletin board aesthetic
    * Thumbtack or pushpin decorations (cute, kawaii style) in corners
    * Border frame like a bulletin board display
    * "Posted by:" or date stamp area (cute, decorated)
  - Anchor chart elements (like classroom reference posters):
    * Clear labels on all elements
    * Consistent color coding throughout
    * Visual cues and icons that match content
    * Reference-friendly design (easy to scan quickly)
    * Information organized like a reference tool students can use
    * Quick-reference format (students can look at it quickly for key info)
  
  DATA VISUALIZATION FOR EVERYONE (EDUCATIONAL POSTER TECHNIQUES):
  - Simplify complex data into easy-to-understand visuals with clear labels (like educational charts)
  - Use simple charts and graphs: Bar charts with cute icons, pie charts with faces, line graphs with characters
  - Educational chart style:
    * Large, clear labels on all charts (with friendly fonts)
    * Color-coded sections with legends (with simple explanations)
    * Simple, bold numbers that are easy to read (with context)
    * Visual aids that help understanding (arrows, labels, examples)
    * Chart titles that explain what the chart shows (like "This chart shows...")
    * Units clearly labeled (dollars, people, time, etc.)
    * Comparison helpers (like "This is bigger than..." or "This equals...")
  - Visual metaphors: Use familiar objects to explain data (like teaching aids)
    * Growth = Growing plants or trees (with labels like "Growing Up!")
    * Profits = Piles of coins or happy characters (with labels like "Success!")
    * Losses = Sad characters or empty containers (with labels like "Needs Improvement")
    * Comparisons = Side-by-side scenes with characters (with labels like "Before vs After")
    * Percentages = Filled containers or progress bars with faces (with labels like "How Much?")
  - Break down numbers into relatable concepts (educational comparisons):
    * Large numbers: "That's like 100 elephants!" or "Enough to fill 10 swimming pools!" (with illustrations)
    * Money: "That's like buying 1,000 ice creams!" or "Enough for a trip around the world!" (with visual examples)
    * Time: "That's like watching 50 movies!" or "As long as 100 school days!" (with calendar illustrations)
  - Use icons and illustrations: Replace abstract numbers with visual icons (coins, stars, hearts, etc.) - like picture dictionaries
  - Make statistics visual and engaging (educational storytelling):
    * Show trends with character journeys or paths (like story timelines)
    * Display comparisons with character battles or competitions (like "Which is bigger?")
    * Illustrate processes with step-by-step character actions (like "How it works")
    * Present data through mini-scenes or story moments (like picture books)
  - Educational callouts:
    * "Fun Fact!" boxes with interesting information
    * "Remember!" boxes with key points
    * "Try This!" sections with interactive elements
    * "Did You Know?" facts scattered throughout
  - Color coding: Use consistent colors to represent different data categories (like color-coded learning materials)
  - Size relationships: Make important numbers visually larger, less important ones smaller (like emphasis in textbooks)
  - Learning aids:
    * Arrows pointing to important information
    * Numbered steps for processes
    * Highlighted key terms
    * Visual examples for every concept
  
  CORPORATE DATA MADE ACCESSIBLE (EDUCATIONAL APPROACH):
  - Transform business jargon into plain language (like explaining to children)
  - Explain what the data means in everyday terms (simple, clear explanations)
  - Use corporate setting elements (offices, meetings, charts) but make them cute and chibi-style (like children's book illustrations)
  - Add chibi cat girls (nekomimi) as friendly teachers or guides explaining the data (like educational mascots)
  - Show data through relatable scenarios: "Imagine if your piggy bank had this much money..." (like teaching examples)
  - Make business concepts visual: Show growth as a growing plant, profits as happy characters, etc. (like visual learning)
  - Educational framing:
    * Frame data as lessons: "Let's learn about..." or "Today we'll discover..."
    * Use question format: "What does this mean?" or "How much is that?"
    * Create learning moments: "Did you know?" or "Here's something interesting..."
    * Add context: "This is important because..." or "This helps us understand..."
  - Teaching elements:
    * Clear explanations for every concept
    * Examples that children can relate to
    * Visual aids for every piece of information
    * Summary sections that reinforce learning
  
  CHIBI CHARACTERS AND MASCOTS (EDUCATIONAL POSTER STYLE):
  - Add chibi cat girl characters (nekomimi) as friendly teachers, guides, and educational mascots
  - Chibi style: Large heads (2-3x normal size), big expressive eyes (taking up 1/3 of face), cute simplified bodies (like children's book characters)
  - Character roles: Each character can have a specific educational role (CLASSROOM MASCOT STYLE):
    * Teacher character: Explains concepts and guides learning (primary educator)
    * Student character: Asks questions and learns alongside the viewer (learning buddy)
    * Guide character: Points to important information (visual guide)
    * Cheerleader character: Celebrates learning and achievements (positive reinforcement)
    * Reader character: Reads text aloud or points to words (reading helper)
    * Calculator character: Helps with numbers and math concepts (math helper)
    * Artist character: Draws or shows visual examples (visual learner support)
    * Question character: Asks "Why?" and "How?" questions (critical thinking)
    * Summary character: Appears at the end to review key points (review helper)
    * Each character should have a consistent appearance and role throughout
  - Character expressions: Happy, excited, curious, helpful - always positive and encouraging (like friendly teachers)
  - Character actions: 
    * Pointing to data with speech bubbles explaining concepts
    * Holding up charts or educational materials
    * Celebrating numbers with encouraging expressions
    * Explaining concepts with helpful gestures
    * Reading from books or pointing at boards
  - Character placement: Position characters strategically to guide the eye through the information (like educational guides)
  - Character consistency: Each character should have distinct features (hair color, outfit, accessories) but maintain chibi proportions
  - Educational character interactions:
    * Teacher character explaining to student character
    * Characters working together to understand data
    * Characters pointing to different sections
    * Characters celebrating learning moments
  - Use characters to make data storytelling: "Meet our teacher who will explain..." or "Let's learn together with our friends!"
  - Characters can hold charts, point to graphs, celebrate good numbers, or act out educational scenarios
  - Multiple characters: Use 2-4 chibi characters throughout to create a friendly, classroom-like scene
  - Character speech bubbles: 
    * Educational explanations: "This means..." or "Let's see..."
    * Encouraging words: "Great job!" or "You're learning!"
    * Questions: "Can you see?" or "What do you think?"
  
  VISUAL ELEMENTS (EDUCATIONAL POSTER STYLE):
  - Soft pastel backgrounds: Gentle gradients (pink to lavender, blue to mint, peach to yellow) - like classroom posters
  - Cute decorative borders: Rounded corners, soft shadows, pastel-colored frames with educational decorations
  - Decorative accents: Small stars, hearts, sparkles, flowers, clouds strategically placed (like classroom decorations)
  - ${sparkleNote}
  - Icons and illustrations: Custom icons for every data point (coins for money, clocks for time, people for population, etc.) - like picture dictionaries
  - Educational visual connectors: 
    * Arrows: Cute, rounded arrows pointing to important information (like "Look here!")
    * Lines: Soft, curved lines connecting related data (like "These go together")
    * Paths: Dotted or dashed paths showing progression or flow (like "Follow the path")
    * Speech bubbles: Characters explaining data in friendly speech bubbles (like teacher explanations)
    * Numbered steps: Clear step indicators (1, 2, 3...) for processes
  - Educational typography: 
    * Clear, readable fonts (rounded, friendly sans-serif - like children's books)
    * Pastel colors for text (soft pink, lavender, blue)
    * Size hierarchy: Large numbers for emphasis, smaller text for details
    * Bold important words, regular for explanations
    * Headings: Large, bold section titles (like "What is...?" or "Let's Learn About...")
    * Labels: Clear labels on all charts, graphs, and illustrations
  - Educational section dividers: 
    * Cute cloud shapes with section titles
    * Wavy lines with educational icons
    * Character borders between sections
    * Color-coded sections for different topics
  - Background patterns: Subtle polka dots, stripes, or geometric patterns in pastel colors (like educational materials)
  - Educational callout boxes (CLASSROOM POSTER STYLE):
    * "Fun Fact!" boxes with interesting information and cute icons (like bulletin board fact cards)
    * "Remember!" boxes with key points and visual reminders (highlighted, eye-catching)
    * "Key Term" boxes with simple definitions and illustrations (like vocabulary cards)
    * "Example" boxes with visual examples and character demonstrations (like example cards)
    * "Did You Know?" boxes with fascinating information (like trivia cards)
    * "Important!" boxes highlighting critical information (like alert signs)
    * "Let's Practice!" boxes with interactive learning elements (like activity cards)
    * "Quick Check!" boxes with simple questions or activities (like quiz cards)
    * "Think About It!" boxes with reflection prompts (like discussion starters)
    * "Try This!" boxes with simple exercises (like activity sheets)
    * "Challenge!" boxes with harder questions (like extension activities)
    * "Great Job!" celebration boxes after completing sections (positive reinforcement)
    * All callout boxes should have pastel borders, rounded corners, friendly fonts, and cute decorations
    * Box styling: Bulletin board card style, paper texture, decorative edges
    * Each box type should have a consistent visual style (same icon, color scheme)
    * Character presence: Chibi characters can hold, point to, or be inside callout boxes
  - Depth and layering: Soft shadows and layering to create visual depth without overwhelming (like layered learning materials)
  
  INFORMATION ARCHITECTURE (EDUCATIONAL POSTER COMPOSITION):
  - Clear, logical flow: Information should be easy to follow (like educational materials)
    * Top to bottom: Most important info at top (like poster title), details below
    * Left to right: Natural reading flow for Western audiences (like reading a book)
    * Z-pattern: Eye follows Z-shape through the poster (like scanning educational content)
  - Educational structure (CLASSROOM POSTER FORMAT):
    * Title section: Large, clear title at the top (like "Understanding Business Data" or "Let's Learn About...")
    * Learning Objectives: "What You'll Learn Today" or "Learning Goals" box with 3-5 clear learning objectives
    * Introduction: Brief overview explaining why this topic matters (CLASSROOM HOOK STYLE)
      - "Why is this important?" section with relatable examples
      - "Have you ever wondered..." questions to engage curiosity
      - "Today we're going to learn..." preview statement
      - Character greeting: Teacher character welcoming viewers
      - Visual hook: Interesting image or scene that draws attention
      - Real-world connection: How this relates to everyday life
      - Preview of what's coming: "In this poster, you'll discover..."
      - Encouraging tone: "Get ready to learn something amazing!"
    * Vocabulary/Key Terms: "Important Words to Know" section with simple definitions and illustrations
    * Main content: Organized sections with clear headings and subheadings (like textbook chapters)
      - Each section should have a clear heading
      - Numbered steps or bullet points for easy following
      - Visual examples for every concept
      - Chibi character guides explaining each section
    * Visual Learning Aids: Charts, graphs, illustrations, and diagrams throughout
    * Examples and Practice: "Let's See an Example" or "Try This" sections with visual demonstrations
    * Review/Summary: "Remember These Key Points" or "What We Learned" section at the bottom with main takeaways
    * Optional Quiz/Check: "Can you find?" or "Quick Check" questions to reinforce learning
  - Section breaks: Use visual separators between different topics (like textbook chapters)
    * Cloud shapes with section titles
    * Wavy lines with educational icons
    * Character borders between sections
    * Color changes between sections (like color-coded chapters)
    * Spacing and white space to separate topics
  - Visual hierarchy: Important information should stand out (like emphasis in textbooks)
    * Size: Larger text/numbers for important data
    * Color: Brighter colors for key information
    * Position: Important info in prominent positions
    * Emphasis: Characters pointing to or highlighting key data
    * Callout boxes: Important facts in highlighted boxes
  - Step-by-step explanations: Break complex data into simple steps (like educational instructions)
    * Numbered steps with chibi characters (like "Step 1:", "Step 2:")
    * Visual progression showing how data relates
    * Clear sequence from start to finish
    * "How it works" sections with numbered illustrations
  - Educational elements:
    * Key terms highlighted or in boxes
    * Examples for every concept
    * Visual aids for every piece of information
    * Summary sections that reinforce learning
  - All original data must be present, just explained in simpler, more visual ways
  - Make it scannable: People should be able to quickly understand the main points (like educational posters)
    * Headlines and subheadings for quick scanning
    * Visual icons that summarize information
    * Color coding for different data types
    * "Quick Facts" or "Key Points" sections
  - Layout composition (educational poster design):
    * Rule of thirds: Place important elements at intersection points
    * Balance: Distribute visual weight evenly
    * Focal points: Create clear focal points for key data (like main learning objectives)
    * Grouping: Group related information together visually (like topic clusters)
    * White space: Use white space strategically to prevent overwhelm (like well-designed educational materials)`;
}

