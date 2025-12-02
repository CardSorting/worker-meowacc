/**
 * Base Prompt Builder
 * Abstract base class for all prompt builders
 * Modernized with better type safety
 */

import type { IPromptBuilder } from '../types.js';

/**
 * Base Prompt Builder
 * Provides common functionality for building prompts
 */
export abstract class BasePromptBuilder implements IPromptBuilder {
  protected readonly sections: string[] = [];

  /**
   * Builds the final prompt string
   */
  abstract build(): string;

  /**
   * Adds a section to the prompt
   */
  protected addSection(section: string): this {
    this.sections.push(section);
    return this;
  }

  /**
   * Combines all sections into a single prompt
   */
  protected combineSections(): string {
    return this.sections.join('\n\n');
  }

  /**
   * Gets the current number of sections
   */
  protected getSectionCount(): number {
    return this.sections.length;
  }

  /**
   * Checks if builder has any sections
   */
  protected hasSections(): boolean {
    return this.sections.length > 0;
  }
}
