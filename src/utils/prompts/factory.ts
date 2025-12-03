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
   * Defaults: nekomimi variant, educational intensity (1)
   */
  static createInfographicPrompt(variant: InfographicVariant = 'nekomimi', intensity: InfographicIntensity = 1): string {
    return new InfographicPromptBuilder(variant, intensity).build();
  }

  /**
   * Creates a prompt - always infographic mode
   * Defaults: nekomimi variant, educational intensity (1)
   */
  static createPrompt(
    variant: InfographicVariant = 'nekomimi',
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
