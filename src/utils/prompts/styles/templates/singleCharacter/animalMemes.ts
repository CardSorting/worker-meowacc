/**
 * Animal Meme Templates
 * Animal-based single character memes
 */

import type { MemeVariant } from '../../../types.js';
import { BaseTemplateBuilder, type TemplateMetadata } from './base.js';

/**
 * Animal memes templates builder
 */
class AnimalMemesBuilder extends BaseTemplateBuilder {
  private readonly templates: Readonly<Partial<Record<MemeVariant, TemplateMetadata>>> = {
    doge: {
      character: 'Shiba Inu dog with cute expression',
      expression: 'Cute, innocent, or adorable',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Doge" or statements in Comic Sans with "wow", "such", "very", "much"',
      composition: 'Character centered, text around character',
      style: 'Cute dog humor, broken English, Comic Sans',
    },
    'doge-v2': {
      character: 'Shiba Inu dog variant',
      expression: 'Cute, innocent, or adorable',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Doge" or statements in Comic Sans with "wow", "such", "very", "much"',
      composition: 'Character centered, text around character',
      style: 'Cute dog humor, broken English, Comic Sans variant',
    },
    'grumpy-cat': {
      character: 'Grumpy Cat with grumpy expression',
      expression: 'Grumpy, displeased, or unimpressed',
      background: 'Simple, often plain or minimal',
      text: 'Text: Grumpy statement or "no" response',
      composition: 'Character centered, text below',
      style: 'Grumpy humor, unimpressed reactions',
    },
    'lol-cats': {
      character: 'Cat with funny expression',
      expression: 'Funny, cute, or amusing',
      background: 'Simple, often plain or minimal',
      text: 'Text: "LOL" or funny cat statement in broken English',
      composition: 'Character centered, text below',
      style: 'Cute cat humor, broken English',
    },
    'nyan-cat': {
      character: 'Nyan Cat (cat with pop-tart body)',
      expression: 'Happy, colorful, or rainbow',
      background: 'Rainbow or colorful space background',
      text: 'Text: "Nyan" or rainbow-related statement',
      composition: 'Character prominent, rainbow trail, text below',
      style: 'Colorful, rainbow aesthetic',
    },
    'business-cat': {
      character: 'Cat in business attire',
      expression: 'Professional, business-like, or serious',
      background: 'Simple, often office or business setting',
      text: 'Text: Business-related statement or advice',
      composition: 'Character centered, text below',
      style: 'Business humor, professional cat',
    },
    'advice-dog': {
      character: 'Dog with helpful expression',
      expression: 'Helpful, advisory, or wise',
      background: 'Simple, often plain or minimal',
      text: 'Top text: "Advice Dog:" or setup\n• Bottom text: Helpful advice or tip',
      composition: 'Character centered, text above and below',
      style: 'Helpful advice, dog version',
    },
    'courage-wolf': {
      character: 'Wolf with courageous expression',
      expression: 'Courageous, brave, or determined',
      background: 'Simple, often plain or minimal',
      text: 'Top text: Situation or context\n• Bottom text: Courageous or brave action',
      composition: 'Character centered, text above and below',
      style: 'Courage, bravery humor',
    },
    'doge-v3': {
      character: 'Shiba Inu dog variant',
      expression: 'Cute, innocent, or adorable',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Doge" or statements in Comic Sans with "wow", "such", "very", "much"',
      composition: 'Character centered, text around character',
      style: 'Cute dog humor, broken English, Comic Sans variant',
    },
    'grumpy-cat-v2': {
      character: 'Grumpy Cat variant',
      expression: 'Grumpy, displeased, or unimpressed',
      background: 'Simple, often plain or minimal',
      text: 'Text: Grumpy statement or "no" response',
      composition: 'Character centered, text below',
      style: 'Grumpy humor, unimpressed reactions variant',
    },
    'happy-cat': {
      character: 'Cat with happy expression',
      expression: 'Happy, joyful, or pleased',
      background: 'Simple, often plain or minimal',
      text: 'Text: Happy or joyful statement',
      composition: 'Character centered, text below',
      style: 'Happy cat humor',
    },
    'cool-cat': {
      character: 'Cat with cool expression',
      expression: 'Cool, confident, or stylish',
      background: 'Simple, often plain or minimal',
      text: 'Text: Cool or confident statement',
      composition: 'Character centered, text below',
      style: 'Cool cat aesthetic',
    },
    'birthday-dog': {
      character: 'Dog with birthday hat',
      expression: 'Happy, celebrating, or excited',
      background: 'Simple, often party or celebration themed',
      text: 'Text: Birthday or celebration statement',
      composition: 'Character with birthday hat, text below',
      style: 'Birthday celebration humor',
    },
    'badass-bear': {
      character: 'Bear with badass expression',
      expression: 'Badass, tough, or intimidating',
      background: 'Simple, often plain or minimal',
      text: 'Text: Badass or tough statement',
      composition: 'Character centered, text below',
      style: 'Badass bear aesthetic',
    },
    'badass-wolf': {
      character: 'Wolf with badass expression',
      expression: 'Badass, tough, or intimidating',
      background: 'Simple, often plain or minimal',
      text: 'Text: Badass or tough statement',
      composition: 'Character centered, text below',
      style: 'Badass wolf aesthetic',
    },
    'conservative-bear': {
      character: 'Bear with conservative expression',
      expression: 'Conservative, traditional, or serious',
      background: 'Simple, often plain or minimal',
      text: 'Text: Conservative or traditional statement',
      composition: 'Character centered, text below',
      style: 'Conservative bear aesthetic',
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

export const ANIMAL_MEMES_TEMPLATES = new AnimalMemesBuilder().getTemplates();

