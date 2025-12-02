/**
 * Meme Templates
 * Detailed descriptions of classic golden era meme formats
 * 87 total meme formats from the golden age of memes (2000s-2010s)
 * 
 * This file now uses the MemeTemplateFactory for better organization and scalability.
 * All templates are organized by style in the templates/ directory.
 * 
 * @see templates/ - Template files organized by meme style
 * @see templates/factory.ts - MemeTemplateFactory for accessing templates
 */

import type { MemeVariant } from '../types.js';
import { MemeTemplateFactory } from './templates/factory.js';

/**
 * Meme template descriptions
 * @deprecated Use MemeTemplateFactory.getAllTemplates() instead
 * Kept for backward compatibility
 */
export const MEME_TEMPLATES: Readonly<Record<MemeVariant, string>> = MemeTemplateFactory.getAllTemplates();

/**
 * Gets meme template description
 * @deprecated Use MemeTemplateFactory.getTemplate() instead
 * Kept for backward compatibility
 */
export function getMemeTemplate(variant: MemeVariant): string {
  return MemeTemplateFactory.getTemplate(variant);
}

/**
 * Gets all available meme variants (excluding 'random')
 * @deprecated Use MemeTemplateFactory.getAvailableVariants() instead
 * Kept for backward compatibility
 */
export function getAvailableMemeVariants(): readonly MemeVariant[] {
  return MemeTemplateFactory.getAvailableVariants();
}

/**
 * Gets random meme variant
 * Excludes 'random' and 'classic' from random selection
 * @deprecated Use MemeTemplateFactory.getRandomVariant() instead
 * Kept for backward compatibility
 */
export function getRandomMemeVariant(): MemeVariant {
  return MemeTemplateFactory.getRandomVariant();
}

/**
 * Gets random meme variant including all options
 * @deprecated Use MemeTemplateFactory.getRandomVariantIncludingClassic() instead
 * Kept for backward compatibility
 */
export function getRandomMemeVariantIncludingClassic(): MemeVariant {
  return MemeTemplateFactory.getRandomVariantIncludingClassic();
}

// Re-export factory for direct access
export { MemeTemplateFactory } from './templates/factory.js';
