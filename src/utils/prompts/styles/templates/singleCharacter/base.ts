/**
 * Base Template Builder
 * Common interface and utilities for single character meme templates
 */

import type { MemeVariant } from '../../../types.js';

/**
 * Template metadata structure
 */
export interface TemplateMetadata {
  readonly character: string;
  readonly expression: string;
  readonly background: string;
  readonly text: string;
  readonly composition: string;
  readonly style: string;
}

/**
 * Base template builder class
 */
export abstract class BaseTemplateBuilder {
  /**
   * Builds a template string from metadata
   */
  protected buildTemplate(
    variantName: string,
    metadata: TemplateMetadata
  ): string {
    return `${variantName.toUpperCase()} FORMAT:
• Single character format
• Character: ${metadata.character}
• Expression: ${metadata.expression}
• Background: ${metadata.background}
• ${metadata.text}
• Composition: ${metadata.composition}
• Style: ${metadata.style}`;
  }

  /**
   * Gets all templates for this builder
   */
  abstract getTemplates(): Readonly<Partial<Record<MemeVariant, string>>>;
}

