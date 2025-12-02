/**
 * Single Character Templates
 * Main export for all single character meme templates
 */

import { SingleCharacterTemplateFactory } from './factory.js';

/**
 * All single character meme templates
 * Uses factory pattern for better organization and maintainability
 */
export const SINGLE_CHARACTER_TEMPLATES = SingleCharacterTemplateFactory.getAllTemplates();

/**
 * Re-export factory for advanced usage
 */
export { SingleCharacterTemplateFactory } from './factory.js';

