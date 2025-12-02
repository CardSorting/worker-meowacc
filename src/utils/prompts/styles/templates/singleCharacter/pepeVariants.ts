/**
 * Pepe Variant Templates
 * All Pepe the Frog related meme templates
 */

import type { MemeVariant } from '../../../types.js';
import { BaseTemplateBuilder, type TemplateMetadata } from './base.js';

/**
 * Pepe variants templates builder
 */
class PepeVariantsBuilder extends BaseTemplateBuilder {
  private readonly templates: Readonly<Partial<Record<MemeVariant, TemplateMetadata>>> = {
    'pepe-the-frog': {
      character: 'Pepe the Frog with various expressions',
      expression: 'Can be happy, sad, smug, crying, or any emotion',
      background: 'Simple, often plain or minimal',
      text: 'Text: Statement matching the emotion',
      composition: 'Character centered, text below',
      style: 'Classic Pepe aesthetic, green frog character',
    },
    'pepe-hands': {
      character: 'Pepe with hands up',
      expression: 'Excited, celebrating, or "hands up" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Exciting or celebratory statement',
      composition: 'Character with hands up, text below',
      style: 'Pepe with raised hands',
    },
    'pepe-smug': {
      character: 'Pepe with smug expression',
      expression: 'Smug, confident, or self-satisfied',
      background: 'Simple, often plain or minimal',
      text: 'Text: Smug or confident statement',
      composition: 'Character centered, text below',
      style: 'Smug Pepe aesthetic',
    },
    'pepe-sad': {
      character: 'Pepe with sad expression',
      expression: 'Sad, disappointed, or melancholic',
      background: 'Simple, often plain or minimal',
      text: 'Text: Sad or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Sad Pepe aesthetic',
    },
    'pepe-happy': {
      character: 'Pepe with happy expression',
      expression: 'Happy, joyful, or pleased',
      background: 'Simple, often plain or minimal',
      text: 'Text: Happy or joyful statement',
      composition: 'Character centered, text below',
      style: 'Happy Pepe aesthetic',
    },
    'pepe-crying': {
      character: 'Pepe with crying expression',
      expression: 'Crying, emotional, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or upsetting statement',
      composition: 'Character centered, text below',
      style: 'Crying Pepe aesthetic',
    },
    'rare-pepe': {
      character: 'Rare or special Pepe variant',
      expression: 'Unique, rare, or special expression',
      background: 'Often elaborate or special',
      text: 'Text: Statement about rarity or specialness',
      composition: 'Character prominent, text below',
      style: 'Rare Pepe aesthetic, often more detailed',
    },
    'feels-good-man': {
      character: 'Pepe with satisfied expression',
      expression: 'Satisfied, good feels, or content',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels good man" or satisfying statement',
      composition: 'Character centered, text below',
      style: 'Satisfied Pepe aesthetic',
    },
    'feels-bad-man': {
      character: 'Pepe with disappointed expression',
      expression: 'Disappointed, bad feels, or let down',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels bad man" or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Disappointed Pepe aesthetic',
    },
    'pepe-feels': {
      character: 'Pepe with emotional expression',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related statement',
      composition: 'Character centered, text below',
      style: 'Emotional Pepe aesthetic',
    },
    'pepe-hands-up': {
      character: 'Pepe with hands raised',
      expression: 'Excited, celebrating, or "hands up" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Exciting or celebratory statement',
      composition: 'Character with hands up, text below',
      style: 'Pepe with raised hands',
    },
    'pepe-smug-face': {
      character: 'Pepe with smug facial expression',
      expression: 'Smug, confident, or self-satisfied',
      background: 'Simple, often plain or minimal',
      text: 'Text: Smug or confident statement',
      composition: 'Character centered, text below',
      style: 'Smug Pepe facial expression',
    },
    'pepe-sad-face': {
      character: 'Pepe with sad facial expression',
      expression: 'Sad, disappointed, or melancholic',
      background: 'Simple, often plain or minimal',
      text: 'Text: Sad or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Sad Pepe facial expression',
    },
    'pepe-happy-face': {
      character: 'Pepe with happy facial expression',
      expression: 'Happy, joyful, or pleased',
      background: 'Simple, often plain or minimal',
      text: 'Text: Happy or joyful statement',
      composition: 'Character centered, text below',
      style: 'Happy Pepe facial expression',
    },
    'pepe-crying-face': {
      character: 'Pepe with crying facial expression',
      expression: 'Crying, emotional, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or upsetting statement',
      composition: 'Character centered, text below',
      style: 'Crying Pepe facial expression',
    },
    'rare-pepe-collection': {
      character: 'Rare or special Pepe variant',
      expression: 'Unique, rare, or special expression',
      background: 'Often elaborate or special',
      text: 'Text: Statement about rarity or specialness',
      composition: 'Character prominent, text below',
      style: 'Rare Pepe aesthetic, collection style',
    },
    'feels-good-man-pepe': {
      character: 'Pepe with satisfied expression',
      expression: 'Satisfied, good feels, or content',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels good man" or satisfying statement',
      composition: 'Character centered, text below',
      style: 'Satisfied Pepe aesthetic',
    },
    'feels-bad-man-pepe': {
      character: 'Pepe with disappointed expression',
      expression: 'Disappointed, bad feels, or let down',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels bad man" or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Disappointed Pepe aesthetic',
    },
    'pepe-frog-classic': {
      character: 'Classic Pepe the Frog',
      expression: 'Classic Pepe expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Classic Pepe statement',
      composition: 'Character centered, text below',
      style: 'Classic Pepe aesthetic',
    },
    'pepe-hands-meme': {
      character: 'Pepe with hands up',
      expression: 'Excited, celebrating, or "hands up" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Exciting or celebratory statement',
      composition: 'Character with hands up, text below',
      style: 'Pepe with raised hands',
    },
    'pepe-smug-meme': {
      character: 'Pepe with smug expression',
      expression: 'Smug, confident, or self-satisfied',
      background: 'Simple, often plain or minimal',
      text: 'Text: Smug or confident statement',
      composition: 'Character centered, text below',
      style: 'Smug Pepe aesthetic',
    },
    'pepe-sad-meme': {
      character: 'Pepe with sad expression',
      expression: 'Sad, disappointed, or melancholic',
      background: 'Simple, often plain or minimal',
      text: 'Text: Sad or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Sad Pepe aesthetic',
    },
    'pepe-happy-meme': {
      character: 'Pepe with happy expression',
      expression: 'Happy, joyful, or pleased',
      background: 'Simple, often plain or minimal',
      text: 'Text: Happy or joyful statement',
      composition: 'Character centered, text below',
      style: 'Happy Pepe aesthetic',
    },
    'pepe-crying-meme': {
      character: 'Pepe with crying expression',
      expression: 'Crying, emotional, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or upsetting statement',
      composition: 'Character centered, text below',
      style: 'Crying Pepe aesthetic',
    },
    'rare-pepe-meme': {
      character: 'Rare or special Pepe variant',
      expression: 'Unique, rare, or special expression',
      background: 'Often elaborate or special',
      text: 'Text: Statement about rarity or specialness',
      composition: 'Character prominent, text below',
      style: 'Rare Pepe aesthetic, often more detailed',
    },
    'feels-good-man-meme': {
      character: 'Pepe with satisfied expression',
      expression: 'Satisfied, good feels, or content',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels good man" or satisfying statement',
      composition: 'Character centered, text below',
      style: 'Satisfied Pepe aesthetic',
    },
    'feels-bad-man-meme': {
      character: 'Pepe with disappointed expression',
      expression: 'Disappointed, bad feels, or let down',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels bad man" or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Disappointed Pepe aesthetic',
    },
    'pepe-frog-meme': {
      character: 'Pepe the Frog with various expressions',
      expression: 'Can be happy, sad, smug, crying, or any emotion',
      background: 'Simple, often plain or minimal',
      text: 'Text: Statement matching the emotion',
      composition: 'Character centered, text below',
      style: 'Classic Pepe aesthetic, green frog character',
    },
    'pepe-hands-classic': {
      character: 'Pepe with hands up',
      expression: 'Excited, celebrating, or "hands up" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Exciting or celebratory statement',
      composition: 'Character with hands up, text below',
      style: 'Pepe with raised hands',
    },
    'pepe-smug-classic': {
      character: 'Pepe with smug expression',
      expression: 'Smug, confident, or self-satisfied',
      background: 'Simple, often plain or minimal',
      text: 'Text: Smug or confident statement',
      composition: 'Character centered, text below',
      style: 'Smug Pepe aesthetic',
    },
    'pepe-sad-classic': {
      character: 'Pepe with sad expression',
      expression: 'Sad, disappointed, or melancholic',
      background: 'Simple, often plain or minimal',
      text: 'Text: Sad or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Sad Pepe aesthetic',
    },
    'pepe-happy-classic': {
      character: 'Pepe with happy expression',
      expression: 'Happy, joyful, or pleased',
      background: 'Simple, often plain or minimal',
      text: 'Text: Happy or joyful statement',
      composition: 'Character centered, text below',
      style: 'Happy Pepe aesthetic',
    },
    'pepe-crying-classic': {
      character: 'Pepe with crying expression',
      expression: 'Crying, emotional, or upset',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or upsetting statement',
      composition: 'Character centered, text below',
      style: 'Crying Pepe aesthetic',
    },
    'rare-pepe-classic': {
      character: 'Rare or special Pepe variant',
      expression: 'Unique, rare, or special expression',
      background: 'Often elaborate or special',
      text: 'Text: Statement about rarity or specialness',
      composition: 'Character prominent, text below',
      style: 'Rare Pepe aesthetic, often more detailed',
    },
    'feels-good-man-classic': {
      character: 'Pepe with satisfied expression',
      expression: 'Satisfied, good feels, or content',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels good man" or satisfying statement',
      composition: 'Character centered, text below',
      style: 'Satisfied Pepe aesthetic',
    },
    'feels-bad-man-classic': {
      character: 'Pepe with disappointed expression',
      expression: 'Disappointed, bad feels, or let down',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Feels bad man" or disappointing statement',
      composition: 'Character centered, text below',
      style: 'Disappointed Pepe aesthetic',
    },
    'pepe-frog-v2': {
      character: 'Pepe the Frog variant',
      expression: 'Various expressions',
      background: 'Simple, often plain or minimal',
      text: 'Text: Statement matching the emotion',
      composition: 'Character centered, text below',
      style: 'Classic Pepe aesthetic variant',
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

export const PEPE_VARIANTS_TEMPLATES = new PepeVariantsBuilder().getTemplates();

