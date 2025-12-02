/**
 * Modern Meme Templates
 * Modern era single character memes (wojak, dat boi, harambe, etc.)
 */

import type { MemeVariant } from '../../../types.js';
import { BaseTemplateBuilder, type TemplateMetadata } from './base.js';

/**
 * Modern memes templates builder
 */
class ModernMemesBuilder extends BaseTemplateBuilder {
  private readonly templates: Readonly<Partial<Record<MemeVariant, TemplateMetadata>>> = {
    wojak: {
      character: 'Wojak (feels guy) with emotional expression',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related text',
      composition: 'Character centered, text below',
      style: 'Simple line art, emotional expression',
    },
    'wojak-feels': {
      character: 'Wojak with emotional expression',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related statement',
      composition: 'Character centered, text below',
      style: 'Emotional Wojak aesthetic',
    },
    'wojak-feels-guy': {
      character: 'Wojak (feels guy) with emotional expression',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related text',
      composition: 'Character centered, text below',
      style: 'Simple line art, emotional expression',
    },
    'wojak-meme': {
      character: 'Wojak (feels guy) with emotional expression',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related text',
      composition: 'Character centered, text below',
      style: 'Simple line art, emotional expression',
    },
    'wojak-v2': {
      character: 'Wojak variant',
      expression: 'Emotional, feels, or contemplative',
      background: 'Simple, often plain or minimal',
      text: 'Text: Emotional or "feels" related text',
      composition: 'Character centered, text below',
      style: 'Simple line art, emotional expression variant',
    },
    'dat-boi': {
      character: 'Frog on unicycle',
      expression: 'Cool, confident, or "dat boi" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Oh shit waddup" or "dat boi" related text',
      composition: 'Character on unicycle, text below',
      style: 'Cool frog on unicycle aesthetic',
    },
    'dat-boi-unicycle': {
      character: 'Frog on unicycle',
      expression: 'Cool, confident, or "dat boi" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Oh shit waddup" or "dat boi" related text',
      composition: 'Character on unicycle, text below',
      style: 'Cool frog on unicycle aesthetic',
    },
    'dat-boi-meme': {
      character: 'Frog on unicycle',
      expression: 'Cool, confident, or "dat boi" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Oh shit waddup" or "dat boi" related text',
      composition: 'Character on unicycle, text below',
      style: 'Cool frog on unicycle aesthetic',
    },
    'dat-boi-classic': {
      character: 'Frog on unicycle',
      expression: 'Cool, confident, or "dat boi" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Oh shit waddup" or "dat boi" related text',
      composition: 'Character on unicycle, text below',
      style: 'Cool frog on unicycle aesthetic',
    },
    'dat-boi-v2': {
      character: 'Frog on unicycle variant',
      expression: 'Cool, confident, or "dat boi" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Oh shit waddup" or "dat boi" related text',
      composition: 'Character on unicycle, text below',
      style: 'Cool frog on unicycle aesthetic variant',
    },
    harambe: {
      character: 'Harambe the gorilla',
      expression: 'Serious, memorial, or tribute expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Tribute or memorial statement',
      composition: 'Character centered, text below',
      style: 'Memorial/tribute aesthetic',
    },
    'harambe-tribute': {
      character: 'Harambe the gorilla',
      expression: 'Serious, memorial, or tribute expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Tribute or memorial statement',
      composition: 'Character centered, text below',
      style: 'Memorial/tribute aesthetic',
    },
    'harambe-meme': {
      character: 'Harambe the gorilla',
      expression: 'Serious, memorial, or tribute expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Tribute or memorial statement',
      composition: 'Character centered, text below',
      style: 'Memorial/tribute aesthetic',
    },
    'harambe-classic': {
      character: 'Harambe the gorilla',
      expression: 'Serious, memorial, or tribute expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Tribute or memorial statement',
      composition: 'Character centered, text below',
      style: 'Memorial/tribute aesthetic',
    },
    'harambe-v2': {
      character: 'Harambe the gorilla variant',
      expression: 'Serious, memorial, or tribute expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Tribute or memorial statement',
      composition: 'Character centered, text below',
      style: 'Memorial/tribute aesthetic variant',
    },
    chad: {
      character: 'Chad with confident expression',
      expression: 'Confident, alpha, or "chad" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Confident or "chad" statement',
      composition: 'Character centered, text below',
      style: 'Chad aesthetic, confident',
    },
    karen: {
      character: 'Karen with demanding expression',
      expression: 'Demanding, entitled, or "Karen" expression',
      background: 'Simple, often plain or minimal',
      text: 'Text: Demanding or entitled statement',
      composition: 'Character centered, text below',
      style: 'Karen aesthetic',
    },
    'bernie-sanders-mittens': {
      character: 'Bernie Sanders with mittens',
      expression: 'Serious, contemplative, or sitting',
      background: 'Simple, often plain or minimal',
      text: 'Text: Statement about sitting or mittens',
      composition: 'Character sitting, text below',
      style: 'Bernie Sanders with mittens aesthetic',
    },
    'surprised-pikachu': {
      character: 'Pikachu with surprised expression',
      expression: 'Surprised, shocked, or amazed',
      background: 'Simple, often plain or minimal',
      text: 'Text: Surprising statement or situation',
      composition: 'Character surprised, text below',
      style: 'Surprise humor, shocked reactions',
    },
    'is-this-a-pigeon': {
      character: 'Character pointing at something, confused',
      expression: 'Confused, questioning, or misidentifying',
      background: 'Simple, often plain or minimal',
      text: 'Text: "Is this a pigeon?" or misidentification',
      composition: 'Character pointing, text below',
      style: 'Misidentification humor, confusion',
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

export const MODERN_MEMES_TEMPLATES = new ModernMemesBuilder().getTemplates();

