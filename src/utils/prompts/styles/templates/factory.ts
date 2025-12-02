/**
 * Meme Template Factory
 * Centralized factory for managing all meme templates by style
 */

import type { MemeVariant } from '../../types.js';
import { COMPARISON_TEMPLATES } from './comparison.js';
import { SINGLE_CHARACTER_TEMPLATES } from './singleCharacter.js';
import { MULTI_PANEL_TEMPLATES } from './multiPanel.js';
import { INTERACTIVE_TEMPLATES } from './interactive.js';
import { SITUATIONAL_TEMPLATES } from './situational.js';
import { SPECIAL_TEMPLATES } from './special.js';

/**
 * Template registry organized by style
 * Includes defensive guards to handle initialization errors
 */
function getTemplateRegistry() {
  try {
    return {
      comparison: COMPARISON_TEMPLATES,
      singleCharacter: SINGLE_CHARACTER_TEMPLATES,
      multiPanel: MULTI_PANEL_TEMPLATES,
      interactive: INTERACTIVE_TEMPLATES,
      situational: SITUATIONAL_TEMPLATES,
      special: SPECIAL_TEMPLATES,
    } as const;
  } catch (error) {
    console.error('Error accessing template registry:', error);
    // Return minimal registry with just comparison templates as fallback
    return {
      comparison: COMPARISON_TEMPLATES || {},
    } as const;
  }
}

const TEMPLATE_REGISTRY = getTemplateRegistry();

/**
 * Combined template map for quick lookup
 * Includes defensive guards to handle initialization errors
 */
let ALL_TEMPLATES: Readonly<Record<MemeVariant, string>> | null = null;

function initializeAllTemplates(): Readonly<Record<MemeVariant, string>> {
  if (!ALL_TEMPLATES) {
    try {
      // Validate that all template objects are initialized
      const templateSources = [
        { name: 'COMPARISON_TEMPLATES', templates: COMPARISON_TEMPLATES },
        { name: 'SINGLE_CHARACTER_TEMPLATES', templates: SINGLE_CHARACTER_TEMPLATES },
        { name: 'MULTI_PANEL_TEMPLATES', templates: MULTI_PANEL_TEMPLATES },
        { name: 'INTERACTIVE_TEMPLATES', templates: INTERACTIVE_TEMPLATES },
        { name: 'SITUATIONAL_TEMPLATES', templates: SITUATIONAL_TEMPLATES },
        { name: 'SPECIAL_TEMPLATES', templates: SPECIAL_TEMPLATES },
      ];
      
      // Check for undefined or null templates (indicates initialization error)
      const invalidTemplates = templateSources.filter(t => !t.templates || typeof t.templates !== 'object');
      if (invalidTemplates.length > 0) {
        console.warn(`Some template modules failed to initialize: ${invalidTemplates.map(t => t.name).join(', ')}`);
      }
      
      // Check for empty template objects (indicates initialization error)
      const emptyTemplates = templateSources.filter(t => 
        t.templates && typeof t.templates === 'object' && Object.keys(t.templates).length === 0
      );
      if (emptyTemplates.length > 0) {
        console.warn(`Some template modules are empty: ${emptyTemplates.map(t => t.name).join(', ')}`);
      }
      
      // Merge all templates, filtering out empty or invalid ones
      const mergedTemplates: Partial<Record<MemeVariant, string>> = {};
      
      for (const { name, templates } of templateSources) {
        if (templates && typeof templates === 'object' && Object.keys(templates).length > 0) {
          // Only merge templates that have actual content
          for (const [variant, template] of Object.entries(templates)) {
            if (template && typeof template === 'string' && template.trim().length > 0) {
              // Only add if not already present (later sources override earlier ones)
              if (!mergedTemplates[variant as MemeVariant]) {
                mergedTemplates[variant as MemeVariant] = template;
              }
            }
          }
        }
      }
      
      ALL_TEMPLATES = mergedTemplates as Readonly<Record<MemeVariant, string>>;
      
      // Validate that we have at least the classic template
      if (!ALL_TEMPLATES.classic) {
        throw new Error('Classic template is missing - critical initialization error');
      }
      
      // Log summary of loaded templates
      const templateCount = Object.keys(ALL_TEMPLATES).length;
      console.log(`Initialized ${templateCount} meme templates successfully`);
    } catch (error) {
      console.error('Error initializing ALL_TEMPLATES:', error);
      // Provide minimal fallback with just classic template
      ALL_TEMPLATES = {
        classic: 'CLASSIC MEME FORMAT:\n• Generic classic meme format',
      } as Record<MemeVariant, string>;
    }
  }
  return ALL_TEMPLATES;
}

// Initialize immediately to catch errors early
initializeAllTemplates();

/**
 * Meme Template Factory
 * Provides centralized access to all meme templates
 */
export class MemeTemplateFactory {
  /**
   * Gets template for a specific meme variant
   * Includes defensive guards for initialization errors
   */
  static getTemplate(variant: MemeVariant): string {
    const templates = initializeAllTemplates();
    const template = templates[variant];
    
    // Check if template exists and has content (not empty string)
    if (template && typeof template === 'string' && template.trim().length > 0) {
      return template;
    }
    
    // Log warning if variant was expected but template is missing/empty
    if (variant in templates) {
      console.warn(`Template for variant "${variant}" exists but is empty or invalid`);
    } else {
      console.warn(`Template not found for variant "${variant}"`);
    }
    
    // Fallback to classic if variant not found
    const classicTemplate = templates.classic;
    if (classicTemplate && typeof classicTemplate === 'string' && classicTemplate.trim().length > 0) {
      console.warn(`Using classic template as fallback for variant "${variant}"`);
      return classicTemplate;
    }
    
    // Last resort fallback
    console.warn(`Template not found for variant "${variant}" and classic template unavailable`);
    return 'CLASSIC MEME FORMAT:\n• Generic classic meme format';
  }

  /**
   * Gets all available meme variants (excluding 'random')
   * Includes defensive guards for initialization errors
   */
  static getAvailableVariants(): readonly MemeVariant[] {
    const templates = initializeAllTemplates();
    return Object.keys(templates).filter(
      v => v !== 'random'
    ) as MemeVariant[];
  }

  /**
   * Gets random meme variant
   * Excludes 'random' and 'classic' from random selection
   */
  static getRandomVariant(): MemeVariant {
    const variants = this.getAvailableVariants().filter(
      v => v !== 'random' && v !== 'classic'
    );
    const randomIndex = Math.floor(Math.random() * variants.length);
    return variants[randomIndex]!;
  }

  /**
   * Gets random meme variant including all options
   */
  static getRandomVariantIncludingClassic(): MemeVariant {
    const variants = this.getAvailableVariants();
    const randomIndex = Math.floor(Math.random() * variants.length);
    return variants[randomIndex]!;
  }

  /**
   * Gets templates by style category
   * Includes defensive guards for initialization errors
   */
  static getTemplatesByStyle(style: keyof typeof TEMPLATE_REGISTRY): Readonly<Partial<Record<MemeVariant, string>>> {
    const registry = getTemplateRegistry();
    const templates = registry[style];
    if (!templates) {
      console.warn(`Template style "${style}" not found in registry`);
      return {};
    }
    return templates;
  }

  /**
   * Gets all templates
   * Includes defensive guards for initialization errors
   */
  static getAllTemplates(): Readonly<Record<MemeVariant, string>> {
    return initializeAllTemplates();
  }

  /**
   * Checks if variant exists in templates
   * Includes defensive guards for initialization errors
   */
  static hasTemplate(variant: MemeVariant): boolean {
    const templates = initializeAllTemplates();
    return variant in templates;
  }

  /**
   * Gets the style category for a variant
   * Includes defensive guards for initialization errors
   * First checks if variant exists in ALL_TEMPLATES, then determines style category
   */
  static getVariantStyle(variant: MemeVariant): keyof typeof TEMPLATE_REGISTRY | null {
    try {
      // First verify the variant exists in ALL_TEMPLATES
      const allTemplates = initializeAllTemplates();
      if (!(variant in allTemplates)) {
        // Variant doesn't exist in any template category
        return null;
      }
      
      // Now find which style category it belongs to
      const registry = getTemplateRegistry();
      for (const [style, templates] of Object.entries(registry)) {
        // Check if templates is valid and not empty, and variant exists in it
        if (templates && typeof templates === 'object' && Object.keys(templates).length > 0 && variant in templates) {
          // Double-check that the template actually has content (not just an empty string)
          const templateContent = templates[variant];
          if (templateContent && typeof templateContent === 'string' && templateContent.trim().length > 0) {
            return style as keyof typeof TEMPLATE_REGISTRY;
          }
        }
      }
    } catch (error) {
      console.warn(`Error getting variant style for "${variant}":`, error);
    }
    return null;
  }
}

