/**
 * Single Character Template Factory
 * Combines all single character meme template categories
 */

import type { MemeVariant } from '../../../types.js';
import { CLASSIC_MEMES_TEMPLATES } from './classicMemes.js';
import { PEPE_VARIANTS_TEMPLATES } from './pepeVariants.js';
import { MODERN_MEMES_TEMPLATES } from './modernMemes.js';
import { RAGE_COMICS_TEMPLATES } from './rageComics.js';
import { ANIMAL_MEMES_TEMPLATES } from './animalMemes.js';
import { CHARACTER_MEMES_TEMPLATES } from './characterMemes.js';

/**
 * Single Character Template Factory
 * Provides centralized access to all single character meme templates
 */
export class SingleCharacterTemplateFactory {
  /**
   * All single character templates combined
   */
  private static readonly ALL_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = {
    ...CLASSIC_MEMES_TEMPLATES,
    ...PEPE_VARIANTS_TEMPLATES,
    ...MODERN_MEMES_TEMPLATES,
    ...RAGE_COMICS_TEMPLATES,
    ...ANIMAL_MEMES_TEMPLATES,
    ...CHARACTER_MEMES_TEMPLATES,
  } as const;

  /**
   * Gets template for a specific meme variant
   */
  static getTemplate(variant: MemeVariant): string | undefined {
    return this.ALL_TEMPLATES[variant];
  }

  /**
   * Gets all single character templates
   */
  static getAllTemplates(): Readonly<Partial<Record<MemeVariant, string>>> {
    return this.ALL_TEMPLATES;
  }

  /**
   * Checks if variant exists in templates
   */
  static hasTemplate(variant: MemeVariant): boolean {
    return variant in this.ALL_TEMPLATES;
  }

  /**
   * Gets templates by category
   */
  static getTemplatesByCategory(category: 'classic' | 'pepe' | 'modern' | 'rage' | 'animal' | 'character'): Readonly<Partial<Record<MemeVariant, string>>> {
    switch (category) {
      case 'classic':
        return CLASSIC_MEMES_TEMPLATES;
      case 'pepe':
        return PEPE_VARIANTS_TEMPLATES;
      case 'modern':
        return MODERN_MEMES_TEMPLATES;
      case 'rage':
        return RAGE_COMICS_TEMPLATES;
      case 'animal':
        return ANIMAL_MEMES_TEMPLATES;
      case 'character':
        return CHARACTER_MEMES_TEMPLATES;
      default:
        return {};
    }
  }
}

