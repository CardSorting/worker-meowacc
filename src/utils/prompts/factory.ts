/**
 * Prompt Factory
 * Factory pattern for creating prompts based on mode and variant
 * Modernized with better type safety and error handling
 */

import type { ModeType, InfographicVariant, InfographicIntensity } from '../../types/prompts.js';
import type { PromptOptions } from './types.js';
import { MemeVariant } from './types.js';
import {
  SocialMediaPromptBuilder,
  RegularImagePromptBuilder,
  InfographicPromptBuilder,
  MangaPanelPromptBuilder,
  MemeModePromptBuilder,
} from './builders/index.js';

/**
 * Prompt Factory
 * Creates prompts using the appropriate builder based on mode and variant
 */
export class PromptFactory {
  /**
   * Creates a prompt for social media posts
   */
  static createSocialMediaPrompt(isPreservation = true): string {
    return new SocialMediaPromptBuilder(isPreservation).build();
  }

  /**
   * Creates a prompt for regular images
   */
  static createRegularImagePrompt(): string {
    return new RegularImagePromptBuilder().build();
  }

  /**
   * Creates a prompt for infographic mode
   */
  static createInfographicPrompt(variant: InfographicVariant = 'kawaii', intensity: InfographicIntensity = 1): string {
    return new InfographicPromptBuilder(variant, intensity).build();
  }

  /**
   * Creates a prompt for manga panel mode
   */
  static createMangaPanelPrompt(variant: InfographicVariant = 'kawaii'): string {
    return new MangaPanelPromptBuilder(variant).build();
  }

  /**
   * Creates a prompt for meme mode
   * If no variant is specified, defaults to random selection
   * Enhanced with content-aware selection for automation
   * 
   * @param memeVariant - The meme variant to use (or undefined/random for random selection)
   * @param logContent - Optional log content for content-aware selection
   * @param customPrompt - Optional custom prompt for content-aware selection
   * @param useContentAware - Whether to use content-aware selection (default: true)
   */
  static createMemePrompt(
    memeVariant?: MemeVariant,
    logContent?: string,
    customPrompt?: string,
    useContentAware: boolean = true
  ): string {
    // Default to random if no variant specified
    const variant = memeVariant ?? MemeVariant.RANDOM;
    return new MemeModePromptBuilder(variant, logContent, customPrompt, useContentAware).build();
  }

  /**
   * Creates a prompt based on mode and variant
   * Modernized with better type safety
   * Enhanced with content-aware selection for meme mode
   */
  static createPrompt(
    mode: ModeType,
    variant?: InfographicVariant,
    memeVariant?: MemeVariant,
    logContent?: string,
    customPrompt?: string,
    useContentAware: boolean = true
  ): string {
    switch (mode) {
      case 'infographic':
        return this.createInfographicPrompt(variant ?? 'kawaii');
      case 'manga-panel':
        return this.createMangaPanelPrompt(variant ?? 'kawaii');
      case 'meme':
        // Default to random if no variant specified, with content-aware selection
        return this.createMemePrompt(
          memeVariant ?? MemeVariant.RANDOM,
          logContent,
          customPrompt,
          useContentAware
        );
      case 'standard':
      default:
        // Standard mode uses regular image or social media prompts
        // This is determined by context, so we return regular image as default
        return this.createRegularImagePrompt();
    }
  }

  /**
   * Creates a prompt from options object
   * Modernized with options pattern
   * Enhanced with content-aware selection for meme mode
   */
  static createPromptFromOptions(options: PromptOptions): string {
    const { mode, variant, memeVariant, isPreservation } = options;
    // Extract content for content-aware selection (if available in options)
    const logContent = (options as any).logContent;
    const customPrompt = (options as any).customPrompt;
    const useContentAware = (options as any).useContentAware !== false; // Default to true
    const intensity = (options as any).intensity ?? 1;

    switch (mode) {
      case 'infographic':
        return this.createInfographicPrompt(variant ?? 'kawaii', intensity);
      case 'manga-panel':
        return this.createMangaPanelPrompt(variant ?? 'kawaii');
      case 'meme':
        // Default to random if no variant specified, with content-aware selection
        return this.createMemePrompt(
          memeVariant ?? MemeVariant.RANDOM,
          logContent,
          customPrompt,
          useContentAware
        );
      case 'standard':
      default:
        return isPreservation
          ? this.createSocialMediaPrompt(true)
          : this.createRegularImagePrompt();
    }
  }
}

/**
 * Enhancement Notes Factory
 * Creates enhancement notes for different scenarios
 */
export class EnhancementNoteFactory {
  private static readonly SOCIAL_MEDIA_NOTE = `
═══════════════════════════════════════════════════════════════
IMPORTANT: SOCIAL MEDIA POST DETECTED
═══════════════════════════════════════════════════════════════
This is a social media post screencap. You MUST:
• Preserve ALL original text exactly (character-by-character), then ADD #MEOWACC hashtag
• Transform ALL people/characters in images to anime cat girl (nekomimi) style
• Maintain UI structure and element positions
• Transform embedded images/photos (especially people/characters), not UI or text
• Keep the result recognizable as a social media post` as const;

  private static readonly REGULAR_IMAGE_NOTE = `
Transform the main subject into a cute anime cat girl (nekomimi) style and create a social media post frame around it.` as const;

  /**
   * Creates a social media enhancement note
   */
  static createSocialMediaNote(): string {
    return this.SOCIAL_MEDIA_NOTE;
  }

  /**
   * Creates a regular image enhancement note
   */
  static createRegularImageNote(): string {
    return this.REGULAR_IMAGE_NOTE;
  }
}
