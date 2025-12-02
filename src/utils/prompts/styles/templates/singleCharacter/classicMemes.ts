/**
 * Classic Meme Templates
 * Original golden era single character memes
 */

import type { MemeVariant } from '../../../types.js';
import { BaseTemplateBuilder, type TemplateMetadata } from './base.js';

/**
 * Classic meme templates builder
 */
class ClassicMemesBuilder extends BaseTemplateBuilder {
  private readonly templates: Readonly<Partial<Record<MemeVariant, TemplateMetadata>>> = {
    'success-kid': {
      character: 'Young child with confident/fist-pump pose',
      expression: 'Triumphant, confident, or satisfied',
      background: 'Simple, often beach or outdoor setting',
      text: 'Top text: Setup or situation\n• Bottom text: Success or achievement',
      composition: 'Character centered, text above and below',
      style: 'Success humor',
    },
    'bad-luck-brian': {
      character: 'Young person with awkward/unfortunate expression',
      expression: 'Disappointed, awkward, or unlucky',
      background: 'Simple, often school photo or plain background',
      text: 'Top text: Setup or situation (seems positive)\n• Bottom text: Unfortunate outcome or twist',
      composition: 'Character centered, text above and below',
      style: 'Unlucky humor',
    },
    wonka: {
      character: 'Willy Wonka with condescending expression',
      expression: 'Smug, condescending, or sarcastic',
      background: 'Simple, often colorful or whimsical',
      text: 'Text: Sarcastic or condescending statement',
      composition: 'Character prominent, text below',
      style: 'Often colorful, whimsical aesthetic',
    },
    'ancient-aliens': {
      character: 'Giorgio Tsoukalos with wild hair and pointing',
      expression: 'Excited, passionate, or intense',
      background: 'Simple, often space or historical themed',
      text: 'Text: "Ancient Aliens" or similar statement',
      composition: 'Character prominent, text below',
      style: 'Often dramatic or intense',
    },
    'first-world-problems': {
      character: 'Woman crying with first world problem',
      expression: 'Crying or upset over trivial issue',
      background: 'Simple, often plain or minimal',
      text: 'Top text: "First World Problems:" or setup\n• Bottom text: Minor inconvenience or trivial problem',
      composition: 'Character centered, text above and below',
      style: 'First world problem humor',
    },
    'socially-awkward-penguin': {
      character: 'Penguin with awkward expression',
      expression: 'Awkward, uncomfortable, or cringe',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Social situation or context\n• Bottom text: Awkward response or action',
      composition: 'Character centered, text above and below',
      style: 'Social awkwardness humor',
    },
    'good-guy-greg': {
      character: 'Greg with friendly, helpful expression',
      expression: 'Genuine, kind, or helpful',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Unexpectedly helpful or kind action',
      composition: 'Character centered, text above and below',
      style: 'Positive, wholesome meme',
    },
    'scumbag-steve': {
      character: 'Steve with scumbag expression',
      expression: 'Selfish, inconsiderate, or scumbag-like',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Selfish or inconsiderate action',
      composition: 'Character centered, text above and below',
      style: 'Negative behavior meme',
    },
    'overly-attached-girlfriend': {
      character: 'Girlfriend with overly attached expression',
      expression: 'Overly attached, clingy, or possessive',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Normal situation or statement\n• Bottom text: Overly attached response or reaction',
      composition: 'Character centered, text above and below',
      style: 'Over-attachment humor',
    },
    philosoraptor: {
      character: 'Raptor with thoughtful expression',
      expression: 'Thoughtful, philosophical, or deep in thought',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Philosophical question or setup\n• Bottom text: Deep thought or realization',
      composition: 'Character centered, text above and below',
      style: 'Philosophical humor, deep thoughts',
    },
    'forever-alone': {
      character: 'Character with lonely expression',
      expression: 'Lonely, sad, or alone',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Forever Alone" or similar lonely statement',
      composition: 'Character centered, text below',
      style: 'Loneliness humor',
    },
    trollface: {
      character: 'Character with trolling expression',
      expression: 'Trolling, mischievous, or smug',
      background: 'Simple, often plain or minimal',
      text: 'Text: Trolling statement or action',
      composition: 'Character centered, text below',
      style: 'Trolling humor',
    },
    'me-gusta': {
      character: 'Character with weird satisfaction expression',
      expression: 'Weird satisfaction, creepy smile, or "me gusta" face',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Me gusta" or weird satisfaction statement',
      composition: 'Character centered, text below',
      style: 'Weird satisfaction humor',
    },
    'poker-face': {
      character: 'Character with poker face expression',
      expression: 'Emotionless, stoic, or poker face',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Statement that should have emotion but doesn\'t',
      composition: 'Character centered, text above and below',
      style: 'Emotionless humor',
    },
    'cereal-guy': {
      character: 'Guy eating cereal with judgmental expression',
      expression: 'Judgmental, disapproving, or critical',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or statement\n• Bottom text: Judgmental response or reaction',
      composition: 'Character centered, text above and below',
      style: 'Judgment humor',
    },
    'hide-the-pain-harold': {
      character: 'Harold with forced smile hiding pain',
      expression: 'Forced smile, hiding pain, or uncomfortable',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Statement that requires hiding pain',
      composition: 'Character centered, text above and below',
      style: 'Pain hiding humor',
    },
    ermahgerd: {
      character: 'Girl with excited expression',
      expression: 'Extremely excited, enthusiastic, or "ermahgerd" face',
      background: 'Simple, often plain or minimal',
      text: 'Text: "ERMAHGERD" followed by excited statement in phonetic spelling',
      composition: 'Character centered, text below',
      style: 'Extreme excitement, phonetic spelling humor',
    },
    'confession-bear': {
      character: 'Bear with confessing expression',
      expression: 'Confessing, admitting, or revealing',
      background: 'Simple, often plain or minimal',
      text: 'Top text: "Confession Bear:" or setup\n• Bottom text: Confession or admission',
      composition: 'Character centered, text above and below',
      style: 'Confession humor',
    },
    'actual-advice-mallard': {
      character: 'Mallard with helpful expression',
      expression: 'Helpful, advisory, or wise',
      background: 'Simple, often plain or minimal',
      text: 'Top text: "Actual Advice Mallard:" or setup\n• Bottom text: Actual helpful advice',
      composition: 'Character centered, text above and below',
      style: 'Helpful advice humor',
    },
    'paranoid-parrot': {
      character: 'Parrot with paranoid expression',
      expression: 'Paranoid, worried, or anxious',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Paranoid thought or worry',
      composition: 'Character centered, text above and below',
      style: 'Paranoia humor',
    },
    'insanity-wolf': {
      character: 'Wolf with insane expression',
      expression: 'Insane, extreme, or wild',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Insane or extreme response/action',
      composition: 'Character centered, text above and below',
      style: 'Insanity humor, extreme actions',
    },
    'scumbag-brain': {
      character: 'Brain with scumbag expression',
      expression: 'Scumbag, selfish, or inconsiderate',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Scumbag thought or action',
      composition: 'Character centered, text above and below',
      style: 'Scumbag brain humor',
    },
    'friendzone-frog': {
      character: 'Frog with friendzone expression',
      expression: 'Friendzoned, rejected, or disappointed',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Friendzone statement or rejection',
      composition: 'Character centered, text above and below',
      style: 'Friendzone humor',
    },
    'college-freshman': {
      character: 'Freshman with naive expression',
      expression: 'Naive, inexperienced, or freshman-like',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Naive or inexperienced response',
      composition: 'Character centered, text above and below',
      style: 'Naivety humor',
    },
    'lady-crying': {
      character: 'Lady with crying expression',
      expression: 'Crying, emotional, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Emotional response or statement',
      composition: 'Character centered, text above and below',
      style: 'Emotional humor',
    },
    'disaster-girl': {
      character: 'Girl with mischievous expression in front of disaster',
      expression: 'Mischievous, enjoying disaster, or causing trouble',
      background: 'Disaster scene (fire, destruction, etc.)',
      text: 'Text: Statement about causing or enjoying disaster',
      composition: 'Character in foreground, disaster in background, text below',
      style: 'Disaster humor, mischievous',
    },
    'bad-luck-brian-v2': {
      character: 'Young person with awkward/unfortunate expression variant',
      expression: 'Disappointed, awkward, or unlucky',
      background: 'Simple, often school photo or plain background',
      text: 'Top text: Setup or situation (seems positive)\n• Bottom text: Unfortunate outcome or twist',
      composition: 'Character centered, text above and below',
      style: 'Unlucky humor variant',
    },
    'disaster-girl-v2': {
      character: 'Girl with mischievous expression in front of disaster variant',
      expression: 'Mischievous, enjoying disaster, or causing trouble',
      background: 'Disaster scene (fire, destruction, etc.)',
      text: 'Text: Statement about causing or enjoying disaster',
      composition: 'Character in foreground, disaster in background, text below',
      style: 'Disaster humor, mischievous variant',
    },
    'good-guy-greg-v3': {
      character: 'Greg with friendly, helpful expression variant',
      expression: 'Genuine, kind, or helpful',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Unexpectedly helpful or kind action',
      composition: 'Character centered, text above and below',
      style: 'Positive, wholesome meme variant',
    },
    'friendzone-frog-v2': {
      character: 'Frog with friendzone expression variant',
      expression: 'Friendzoned, rejected, or disappointed',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Friendzone statement or rejection',
      composition: 'Character centered, text above and below',
      style: 'Friendzone humor variant',
    },
    'awkward-moment-seal-v2': {
      character: 'Seal with awkward expression variant',
      expression: 'Awkward, uncomfortable, or cringe',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Awkward moment when" or awkward situation',
      composition: 'Character centered, text below',
      style: 'Awkward situation humor variant',
    },
    'hidden-agenda-owl-v2': {
      character: 'Owl with suspicious expression variant',
      expression: 'Suspicious, hidden agenda, or scheming',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Hidden agenda" or suspicious statement',
      composition: 'Character centered, text below',
      style: 'Hidden agenda owl aesthetic variant',
    },
  } as const;

  getTemplates(): Readonly<Partial<Record<MemeVariant, string>>> {
    const result: Partial<Record<MemeVariant, string>> = {};
    
    for (const [variant, metadata] of Object.entries(this.templates)) {
      result[variant as MemeVariant] = this.buildTemplate(
        variant.replace(/-/g, ' '),
        metadata
      );
    }
    
    return result;
  }
}

export const CLASSIC_MEMES_TEMPLATES = new ClassicMemesBuilder().getTemplates();

