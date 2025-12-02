/**
 * Single Character Meme Templates
 * Memes featuring a single character with text
 * 
 * This file now uses a factory pattern with better separation of concerns.
 * Templates are organized by category in the singleCharacter/ directory:
 * - classicMemes.ts: Original golden era memes
 * - pepeVariants.ts: All Pepe the Frog variants
 * - modernMemes.ts: Modern era memes (wojak, dat boi, harambe, etc.)
 * - rageComics.ts: Rage comic style memes
 * - animalMemes.ts: Animal-based memes
 * - characterMemes.ts: Character-based memes (pop culture, celebrities)
 * 
 * The factory pattern provides:
 * - Better organization and maintainability
 * - Separation of concerns by category
 * - Easier testing and extension
 * - Type-safe template building
 */

import type { MemeVariant } from '../../types.js';
import { SINGLE_CHARACTER_TEMPLATES as FACTORY_TEMPLATES } from './singleCharacter/index.js';

/**
 * Single Character Templates
 * Re-exported from factory for backward compatibility
 * Includes defensive guards to prevent circular dependency errors
 */
let SINGLE_CHARACTER_TEMPLATES_CACHE: Readonly<Partial<Record<MemeVariant, string>>> | null = null;

function initializeSingleCharacterTemplates(): Readonly<Partial<Record<MemeVariant, string>>> {
  if (!SINGLE_CHARACTER_TEMPLATES_CACHE) {
    try {
      // Validate that the imported templates exist and are valid
      if (!FACTORY_TEMPLATES || typeof FACTORY_TEMPLATES !== 'object') {
        throw new Error('SINGLE_CHARACTER_TEMPLATES is not a valid object - possible initialization error');
      }
      SINGLE_CHARACTER_TEMPLATES_CACHE = FACTORY_TEMPLATES;
    } catch (error) {
      // Defensive guard: if initialization fails, provide empty fallback
      console.error('Failed to initialize SINGLE_CHARACTER_TEMPLATES, using empty fallback:', error);
      SINGLE_CHARACTER_TEMPLATES_CACHE = {} as Readonly<Partial<Record<MemeVariant, string>>>;
    }
  }
  return SINGLE_CHARACTER_TEMPLATES_CACHE;
}

// Initialize immediately but with error handling
try {
  SINGLE_CHARACTER_TEMPLATES_CACHE = initializeSingleCharacterTemplates();
} catch (error) {
  console.error('Error during SINGLE_CHARACTER_TEMPLATES initialization:', error);
  SINGLE_CHARACTER_TEMPLATES_CACHE = {} as Readonly<Partial<Record<MemeVariant, string>>>;
}

// Export with defensive guards
export const SINGLE_CHARACTER_TEMPLATES: Readonly<Partial<Record<MemeVariant, string>>> = 
  SINGLE_CHARACTER_TEMPLATES_CACHE || ({} as Readonly<Partial<Record<MemeVariant, string>>>);
