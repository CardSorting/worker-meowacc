/**
 * Meme Text Guidance
 * Text placement and content guidance for different meme variants
 */

import { MemeVariant } from '../types.js';

/**
 * Text guidance for each meme variant
 */
export const MEME_TEXT_GUIDANCE: Readonly<Partial<Record<MemeVariant, string>>> = {
  drake: '  - Top text: First option (usually negative/rejected)\n  - Bottom text: Second option (usually positive/preferred)',
  'distracted-boyfriend': '  - Text: Describe the situation or comparison\n  - Usually one main text describing the distraction',
  'success-kid': '  - Top text: Setup or situation\n  - Bottom text: Success or achievement',
  'bad-luck-brian': '  - Top text: Setup (seems positive)\n  - Bottom text: Unfortunate outcome or twist',
  'two-buttons': '  - Button labels: Two options or choices\n  - Text: Describe the dilemma',
  'change-my-mind': '  - Sign text: Controversial or opinionated statement\n  - Text: "Change my mind" or similar challenge',
  'this-is-fine': '  - Text: "This is fine" or similar acceptance phrase\n  - Usually one main text',
  'expanding-brain': '  - Text: Four levels of increasing sophistication\n  - Each panel has its own text',
  'drake-hotline': '  - Top text: Rejected option\n  - Bottom text: Accepted option',
  wonka: '  - Text: Sarcastic or condescending statement\n  - Usually one main text below character',
  'ancient-aliens': '  - Text: "Ancient Aliens" or similar statement\n  - Usually one main text below character',
  'first-world-problems': '  - Top text: "First World Problems:" or setup\n  - Bottom text: Minor inconvenience or trivial problem',
  'socially-awkward-penguin': '  - Top text: Social situation or context\n  - Bottom text: Awkward response or action',
  'good-guy-greg': '  - Top text: Situation or context\n  - Bottom text: Unexpectedly helpful or kind action',
  'scumbag-steve': '  - Top text: Situation or context\n  - Bottom text: Selfish or inconsiderate action',
  'overly-attached-girlfriend': '  - Top text: Normal situation or statement\n  - Bottom text: Overly attached response or reaction',
  'y-u-no': '  - Text: "Y U NO" followed by action or statement\n  - Integrated with character',
  philosoraptor: '  - Top text: Philosophical question or setup\n  - Bottom text: Deep thought or realization',
  'forever-alone': '  - Text: "Forever Alone" or similar lonely statement\n  - Usually one main text below character',
  trollface: '  - Text: Trolling statement or action\n  - Usually one main text below character',
  'me-gusta': '  - Text: "Me gusta" or weird satisfaction statement\n  - Usually one main text below character',
  'poker-face': '  - Top text: Situation or context\n  - Bottom text: Statement that should have emotion but doesn\'t',
  'cereal-guy': '  - Top text: Situation or statement\n  - Bottom text: Judgmental response or reaction',
  'hide-the-pain-harold': '  - Top text: Situation or context\n  - Bottom text: Statement that requires hiding pain',
  ermahgerd: '  - Text: "ERMAHGERD" followed by excited statement in phonetic spelling\n  - Usually one main text below character',
  'confession-bear': '  - Top text: "Confession Bear:" or setup\n  - Bottom text: Confession or admission',
  'actual-advice-mallard': '  - Top text: "Actual Advice Mallard:" or setup\n  - Bottom text: Actual helpful advice',
  'paranoid-parrot': '  - Top text: Situation or context\n  - Bottom text: Paranoid thought or worry',
  'insanity-wolf': '  - Top text: Situation or context\n  - Bottom text: Insane or extreme response/action',
  'scumbag-brain': '  - Top text: Situation or context\n  - Bottom text: Scumbag thought or action',
  'social-awkward-awesome': '  - Top text: Describes awkwardness\n  - Bottom text: Describes awesomeness',
  'friendzone-frog': '  - Top text: Situation or context\n  - Bottom text: Friendzone statement or rejection',
  'college-freshman': '  - Top text: Situation or context\n  - Bottom text: Naive or inexperienced response',
  'lady-crying': '  - Top text: Situation or context\n  - Bottom text: Emotional response or statement',
  'disaster-girl': '  - Text: Statement about causing or enjoying disaster\n  - Usually one main text below character',
  'evil-kermit': '  - Top text: Good advice\n  - Bottom text: Evil temptation',
  'rage-comic': '  - Text: Rage comic style text with broken English\n  - Usually one main text below character',
  'okay-guy': '  - Text: "Okay" or accepting statement\n  - Usually one main text below character',
  'challenge-accepted': '  - Text: "Challenge Accepted" or similar\n  - Usually one main text below character',
  'not-sure-if': '  - Top text: "Not sure if" followed by first option\n  - Bottom text: "or" followed by second option',
  'fry-squinting': '  - Top text: "Not sure if" or skeptical statement\n  - Bottom text: Alternative possibility or doubt',
  'one-does-not-simply': '  - Text: "One does not simply" followed by action\n  - Usually one main text below character',
  '10-guy': '  - Text: Statement that seems profound but is actually high\n  - Usually one main text below character',
  'scumbag-stacy': '  - Top text: Situation or context\n  - Bottom text: Selfish or inconsiderate action',
  'good-girl-gina': '  - Top text: Situation or context\n  - Bottom text: Unexpectedly helpful or kind action',
  'successful-black-man': '  - Top text: Situation or context\n  - Bottom text: Successful or accomplished action',
  'first-day-on-internet': '  - Text: "First day on the internet?" or naive statement\n  - Usually one main text below character',
  'muscle-rage': '  - Text: Angry statement or frustration\n  - Usually one main text below character',
  derp: '  - Text: "Derp" or silly statement\n  - Usually one main text below character',
  derpina: '  - Text: "Derpina" or silly statement\n  - Usually one main text below character',
  fuuuu: '  - Text: "FUUUU" or extreme frustration statement\n  - Usually one main text below character',
  'yao-ming': '  - Text: Laughing statement or reaction\n  - Usually one main text below character',
  'chuck-norris': '  - Text: "Chuck Norris" fact or statement\n  - Usually one main text below character',
  'epic-win': '  - Text: "EPIC WIN" or victory statement\n  - Usually one main text below character',
  'epic-fail': '  - Text: "EPIC FAIL" or failure statement\n  - Usually one main text below character',
  'like-a-boss': '  - Text: "Like a boss" or boss statement\n  - Usually one main text below character',
  'cool-story-bro': '  - Text: "Cool story bro" or dismissive statement\n  - Usually one main text below character',
  'deal-with-it': '  - Text: "Deal with it" or confident statement\n  - Usually one main text below character',
  'not-bad': '  - Text: "Not bad" or approving statement\n  - Usually one main text below character',
  'i-know-that-feel-bro': '  - Text: "I know that feel bro" or empathetic statement\n  - Usually one main text below character',
  'sad-keanu': '  - Text: Sad or melancholic statement\n  - Usually one main text below character',
  'courage-wolf': '  - Top text: Situation or context\n  - Bottom text: Courageous or brave action',
  'advice-dog': '  - Top text: "Advice Dog:" or setup\n  - Bottom text: Helpful advice or tip',
  'business-cat': '  - Text: Business-related statement or advice\n  - Usually one main text below character',
  'lol-cats': '  - Text: "LOL" or funny cat statement in broken English\n  - Usually one main text below character',
  'nyan-cat': '  - Text: "Nyan" or rainbow-related statement\n  - Usually one main text below character',
  doge: '  - Text: "Doge" or statements in Comic Sans with "wow", "such", "very", "much"\n  - Text around character',
  'grumpy-cat': '  - Text: Grumpy statement or "no" response\n  - Usually one main text below character',
  'successful-african': '  - Top text: Situation or context\n  - Bottom text: Successful or accomplished action',
  'unhelpful-high-school-teacher': '  - Top text: Student question or situation\n  - Bottom text: Unhelpful teacher response',
  'overly-manly-man': '  - Top text: Situation or context\n  - Bottom text: Overly manly response or action',
  'socially-awesome-penguin': '  - Top text: Social situation or context\n  - Bottom text: Awesome or socially skilled response',
  'awkward-moment-seal': '  - Text: "Awkward moment when" or awkward situation\n  - Usually one main text below character',
  'bad-joke-eel': '  - Text: Bad joke or pun\n  - Usually one main text below character',
  'brace-yourselves': '  - Text: "Brace yourselves" followed by what\'s coming\n  - Usually one main text below character',
  'matrix-morpheus': '  - Text: "What if I told you" or philosophical statement\n  - Usually one main text below character',
  'picard-facepalm': '  - Text: Situation that causes facepalm\n  - Usually one main text below character',
  'sparta-leonidas': '  - Text: "THIS IS SPARTA!" or intense statement\n  - Usually one main text below character',
  'disappointed-black-guy': '  - Text: Disappointment statement or "really?" reaction\n  - Usually one main text below character',
  'excited-minions': '  - Text: Excited statement or reaction\n  - Usually one main text below character',
  'mocking-spongebob': '  - Left panel: Normal text (capitalized normally)\n  - Right panel: Mocking text (alternating caps: MoCkInG)',
  'drake-no': '  - Text: "No" or rejection statement\n  - Usually one main text below character',
  'drake-yes': '  - Text: "Yes" or approval statement\n  - Usually one main text below character',
  'is-this-a-pigeon': '  - Text: "Is this a pigeon?" or misidentification\n  - Usually one main text below character',
  'surprised-pikachu': '  - Text: Surprising statement or situation\n  - Usually one main text below character',
  'distracted-boyfriend-girl': '  - Text: Usually describes the situation or comparison\n  - Usually one main text describing the distraction',
} as const;

/**
 * Gets text guidance for a meme variant
 */
export function getMemeTextGuidance(variant: MemeVariant): string {
  return MEME_TEXT_GUIDANCE[variant] || '';
}

/**
 * Checks if variant has specific text guidance
 */
export function hasTextGuidance(variant: MemeVariant): boolean {
  return variant in MEME_TEXT_GUIDANCE;
}

