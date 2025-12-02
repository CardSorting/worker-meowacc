/**
 * Meme Style
 * Classic golden age meme aesthetic (2000s-2010s)
 * Enhanced with multiple meme variant support
 */

import { ANIME_CAT_GIRL_TRANSFORMATION } from '../sections/transformation.js';
import type { MemeStyleConfig } from '../types.js';
import { SparkleIntensity, MemeVariant } from '../types.js';

export const MEME_TRANSFORMATION = ANIME_CAT_GIRL_TRANSFORMATION;

export const MEME_ARTSTYLE = `CLASSIC GOLDEN AGE MEME ARTSTYLE (2000s-2010s ERA):
• Apply iconic meme aesthetic from the golden age of internet memes:

  VISUAL STYLE:
  - Bold, high-contrast colors: Vibrant primary colors (red, blue, yellow, green) with strong saturation
  - Simple, clean backgrounds: Solid colors, gradients, or minimal patterns
  - Impact font text: Bold, white text with black outline (or vice versa) - the classic meme font style
  - Bold text placement: Text positioned prominently at top and/or bottom of image
  - Simple composition: Clear focal point, uncluttered layout
  - Classic meme formats: Apply recognizable meme template structures when appropriate:
    * Drake pointing format (approving vs disapproving)
    * Distracted boyfriend format (three-panel comparison)
    * Success kid / Bad luck Brian format (single character with text)
    * Two buttons format (choice between two options)
    * Change my mind format (person at table)
    * This is fine format (character in situation)
    * Expanding brain format (multi-panel progression)
    * Drake Hotline Bling format (phone call choice)
    * Wonka format (condescending character)
    * Ancient Aliens format (excited pointing character)
    * And other classic meme templates
  
  TEXT STYLING (CRITICAL):
  - Impact font or similar bold sans-serif font
  - White text with black outline (or black text with white outline) for maximum readability
  - Large, bold text size - easily readable at small sizes
  - Text positioned at top (setup) and/or bottom (punchline) of image
  - Minimal text - short, punchy phrases
  - All caps or mixed case depending on meme format
  - Text should be clearly readable against any background
  
  COLOR PALETTE:
  - Bold, saturated colors: Primary colors (red #FF0000, blue #0000FF, yellow #FFFF00, green #00FF00)
  - High contrast: Strong contrast between elements for clarity
  - Simple gradients: Basic linear gradients when used
  - Solid backgrounds: Often solid colors or simple patterns
  - Vibrant but not overwhelming: Colors should pop but maintain readability
  
  COMPOSITION & LAYOUT:
  - Simple, clear layouts: Easy to understand at a glance
  - Strong focal point: Main subject clearly emphasized
  - Balanced composition: Visual weight distributed appropriately
  - Generous white space: Text areas have clear space around them
  - Classic meme framing: Square or 4:3 aspect ratio preferred (classic meme format)
  
  MEME-SPECIFIC ELEMENTS:
  - Reaction faces: Classic reaction expressions when appropriate
  - Comparison formats: Side-by-side or top-bottom comparisons
  - Panel formats: Multi-panel memes with clear separation
  - Iconic poses: Classic meme poses and gestures
  - Recognizable formats: Use well-known meme template structures`;

export const MEME_STYLE_CONFIG = {
  name: 'meme',
  displayName: 'Classic Meme',
  transformation: MEME_TRANSFORMATION,
  artstyle: MEME_ARTSTYLE,
  font: 'Impact',
  sparkleIntensity: SparkleIntensity.STANDARD,
  colorPalette: {
    primary: ['Red', 'Blue', 'Yellow', 'Green'] as const,
    effects: ['High contrast', 'Bold colors'] as const,
  },
  aspectRatio: ['Square (1:1)', '4:3'] as const,
  specialFeatures: ['Impact font text', 'High contrast', 'Classic meme templates', 'Multiple meme variants'] as const,
  memeVariants: [
    // Original 12
    MemeVariant.DRAKE,
    MemeVariant.DISTRACTED_BOYFRIEND,
    MemeVariant.SUCCESS_KID,
    MemeVariant.BAD_LUCK_BRIAN,
    MemeVariant.TWO_BUTTONS,
    MemeVariant.CHANGE_MY_MIND,
    MemeVariant.THIS_IS_FINE,
    MemeVariant.EXPANDING_BRAIN,
    MemeVariant.DRAKE_HOTLINE,
    MemeVariant.WONKA,
    MemeVariant.ANCIENT_ALIENS,
    MemeVariant.CLASSIC,
    // Additional 25
    MemeVariant.FIRST_WORLD_PROBLEMS,
    MemeVariant.SOCIALLY_AWKWARD_PENGUIN,
    MemeVariant.GOOD_GUY_GREG,
    MemeVariant.SCUMBAG_STEVE,
    MemeVariant.OVERLY_ATTACHED_GIRLFRIEND,
    MemeVariant.Y_U_NO,
    MemeVariant.PHILOSORAPTOR,
    MemeVariant.FOREVER_ALONE,
    MemeVariant.TROLLFACE,
    MemeVariant.ME_GUSTA,
    MemeVariant.POKER_FACE,
    MemeVariant.CEREAL_GUY,
    MemeVariant.HIDE_THE_PAIN_HAROLD,
    MemeVariant.ERMAHGERD,
    MemeVariant.CONFESSION_BEAR,
    MemeVariant.ACTUAL_ADVICE_MALLARD,
    MemeVariant.PARANOID_PARROT,
    MemeVariant.INSANITY_WOLF,
    MemeVariant.SCUMBAG_BRAIN,
    MemeVariant.SOCIAL_AWKWARD_AWESOME,
    MemeVariant.FRIENDZONE_FROG,
    MemeVariant.COLLEGE_FRESHMAN,
    MemeVariant.LADY_CRYING,
    MemeVariant.DISASTER_GIRL,
    MemeVariant.EVIL_KERMIT,
    // Additional 50 golden era memes
    MemeVariant.RAGE_COMIC,
    MemeVariant.OKAY_GUY,
    MemeVariant.CHALLENGE_ACCEPTED,
    MemeVariant.NOT_SURE_IF,
    MemeVariant.FRY_SQUINTING,
    MemeVariant.ONE_DOES_NOT_SIMPLY,
    MemeVariant.TEN_GUY,
    MemeVariant.SCUMBAG_STACY,
    MemeVariant.GOOD_GIRL_GINA,
    MemeVariant.SUCCESSFUL_BLACK_MAN,
    MemeVariant.FIRST_DAY_ON_INTERNET,
    MemeVariant.MUSCLE_RAGE,
    MemeVariant.DERP,
    MemeVariant.DERPINA,
    MemeVariant.FUUUU,
    MemeVariant.YAO_MING,
    MemeVariant.CHUCK_NORRIS,
    MemeVariant.EPIC_WIN,
    MemeVariant.EPIC_FAIL,
    MemeVariant.LIKE_A_BOSS,
    MemeVariant.COOL_STORY_BRO,
    MemeVariant.DEAL_WITH_IT,
    MemeVariant.NOT_BAD,
    MemeVariant.I_KNOW_THAT_FEEL_BRO,
    MemeVariant.SAD_KEANU,
    MemeVariant.COURAGE_WOLF,
    MemeVariant.ADVICE_DOG,
    MemeVariant.BUSINESS_CAT,
    MemeVariant.LOL_CATS,
    MemeVariant.NYAN_CAT,
    MemeVariant.DOGE,
    MemeVariant.GRUMPY_CAT,
    MemeVariant.SUCCESSFUL_AFRICAN,
    MemeVariant.UNHELPFUL_HIGH_SCHOOL_TEACHER,
    MemeVariant.OVERLY_MANLY_MAN,
    MemeVariant.SOCIALLY_AWESOME_PENGUIN,
    MemeVariant.AWKWARD_MOMENT_SEAL,
    MemeVariant.BAD_JOKE_EEL,
    MemeVariant.BRACE_YOURSELVES,
    MemeVariant.MATRIX_MORPHEUS,
    MemeVariant.PICARD_FACEPALM,
    MemeVariant.SPARTA_LEONIDAS,
    MemeVariant.DISAPPOINTED_BLACK_GUY,
    MemeVariant.EXCITED_MINIONS,
    MemeVariant.MOCKING_SPONGEBOB,
    MemeVariant.DRAKE_NO,
    MemeVariant.DRAKE_YES,
    MemeVariant.IS_THIS_A_PIGEON,
    MemeVariant.SURPRISED_PIKACHU,
    MemeVariant.DISTRACTED_BOYFRIEND_GIRL,
    MemeVariant.RANDOM,
  ] as const,
} as const satisfies MemeStyleConfig;
