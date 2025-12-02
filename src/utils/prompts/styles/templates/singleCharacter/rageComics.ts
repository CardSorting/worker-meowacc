/**
 * Rage Comic Templates
 * Rage comic style single character memes
 */

import type { MemeVariant } from '../../../types.js';
import { BaseTemplateBuilder, type TemplateMetadata } from './base.js';

/**
 * Rage comics templates builder
 */
class RageComicsBuilder extends BaseTemplateBuilder {
  private readonly templates: Readonly<Partial<Record<MemeVariant, TemplateMetadata>>> = {
    'rage-comic': {
      character: 'Rage comic character with angry expression',
      expression: 'Angry, frustrated, or enraged',
      background: 'Simple, often plain or minimal',
      text: 'Text: Rage comic style text with broken English',
      composition: 'Character prominent, text below',
      style: 'Classic rage comic aesthetic with bold lines',
    },
    derp: {
      character: 'Character with derp expression (crossed eyes, tongue out)',
      expression: 'Derp, silly, or goofy',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Derp" or silly statement',
      composition: 'Character centered, text below',
      style: 'Silly, goofy humor',
    },
    derpina: {
      character: 'Female character with derp expression',
      expression: 'Derp, silly, or goofy (female version)',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Derpina" or silly statement',
      composition: 'Character centered, text below',
      style: 'Silly, goofy humor, female version',
    },
    fuuuu: {
      character: 'Rage comic character with extreme frustration',
      expression: 'Extremely frustrated, angry, or enraged',
      background: 'Simple, often plain or minimal',
      text: 'Text: "FUUUU" or extreme frustration statement',
      composition: 'Character prominent, text below',
      style: 'Extreme frustration, rage comic',
    },
    'muscle-rage': {
      character: 'Rage comic character with muscles, angry',
      expression: 'Angry, enraged, or frustrated',
      background: 'Simple, often plain or minimal',
      text: 'Text: Angry statement or frustration',
      composition: 'Character prominent, text below',
      style: 'Rage comic aesthetic, muscle version',
    },
    'derpina-v2': {
      character: 'Female character with derp expression variant',
      expression: 'Derp, silly, or goofy (female version)',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Derpina" or silly statement',
      composition: 'Character centered, text below',
      style: 'Silly, goofy humor, female version variant',
    },
    'butthurt-dweeb': {
      character: 'Rage comic character with butthurt expression',
      expression: 'Butthurt, offended, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Text: Butthurt or offended statement',
      composition: 'Character prominent, text below',
      style: 'Butthurt humor, rage comic',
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

export const RAGE_COMICS_TEMPLATES = new RageComicsBuilder().getTemplates();

