/**
 * Prompt Factory
 * Simplified to only support infographic mode
 */

import type { InfographicVariant, InfographicIntensity } from '../../types/prompts.js';
import { InfographicPromptBuilder } from './builders/InfographicPromptBuilder.js';

/**
 * Prompt Factory
 * Creates infographic prompts with variant and intensity support
 */
export class PromptFactory {
  /**
   * Creates a prompt for infographic mode
   */
  static createInfographicPrompt(variant: InfographicVariant = 'kawaii', intensity: InfographicIntensity = 1): string {
    return new InfographicPromptBuilder(variant, intensity).build();
  }

  /**
   * Creates a prompt - always infographic mode
   */
  static createPrompt(
    variant: InfographicVariant = 'kawaii',
    intensity: InfographicIntensity = 1
  ): string {
    return this.createInfographicPrompt(variant, intensity);
  }
}

/**
 * Enhancement Notes Factory (deprecated - kept for backward compatibility)
 */
export class EnhancementNoteFactory {
  /**
   * No-op - kept for backward compatibility
   */
  static createSocialMediaNote(): string {
    return '';
  }

  /**
   * No-op - kept for backward compatibility
   */
  static createRegularImageNote(): string {
    return '';
  }
}
