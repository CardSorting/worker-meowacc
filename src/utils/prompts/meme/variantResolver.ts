/**
 * Meme Variant Resolver
 * Handles variant resolution logic only
 * Delegates selection to specialized modules for better separation of concerns
 */

import { MemeVariant } from '../types.js';
import { selectRandomVariantWithVariety } from './randomVariantSelector.js';
import { getContentAwareSelector } from './lazyContentAwareSelector.js';

/**
 * Resolves meme variant to a specific format
 * Handles random selection and undefined variants
 * Enhanced with content-aware selection for better automation
 */
export class MemeVariantResolver {

  /**
   * Resolves a meme variant to a specific format
   * If variant is 'random' or undefined, delegates to appropriate selection strategy
   * 
   * @param variant - The variant to resolve (or undefined/random for random selection)
   * @param logContent - Optional log content for content-aware selection
   * @param customPrompt - Optional custom prompt for content-aware selection
   * @param useContentAware - Whether to use content-aware selection (default: true for automation)
   */
  static resolve(
    variant?: MemeVariant,
    logContent?: string,
    customPrompt?: string,
    useContentAware: boolean = true
  ): MemeVariant {
    // If a specific variant is provided, return it
    if (variant && variant !== MemeVariant.RANDOM) {
      return variant;
    }
    
    // For random selection, choose strategy based on available content
    if (useContentAware && (logContent || customPrompt)) {
      try {
        // Use content-aware selection when content is available
        const contentAwareSelector = getContentAwareSelector();
        if (!contentAwareSelector || !contentAwareSelector.selectContentAwareVariant) {
          console.warn('Content-aware selector not available, falling back to random selection');
          return selectRandomVariantWithVariety();
        }
        return contentAwareSelector.selectContentAwareVariant(logContent, customPrompt, 0.15);
      } catch (error) {
        // Defensive guard: if content-aware selector fails to initialize, fall back to random
        console.warn('Error accessing content-aware selector, falling back to random selection:', error);
        return selectRandomVariantWithVariety();
      }
    }
    
    // Fall back to random selection with variety management
    return selectRandomVariantWithVariety();
  }

  /**
   * Checks if variant should use template-specific instructions
   */
  static shouldUseTemplate(variant: MemeVariant): boolean {
    return variant !== MemeVariant.CLASSIC && variant !== MemeVariant.RANDOM;
  }

  /**
   * Checks if variant is the random variant
   */
  static isRandom(variant?: MemeVariant): boolean {
    return variant === MemeVariant.RANDOM || !variant;
  }

  /**
   * Gets resolved variant and whether it was randomly selected
   * Enhanced with content-aware selection
   * 
   * @param variant - The variant to resolve
   * @param logContent - Optional log content for content-aware selection
   * @param customPrompt - Optional custom prompt for content-aware selection
   * @param useContentAware - Whether to use content-aware selection (default: true)
   */
  static resolveWithMetadata(
    variant?: MemeVariant,
    logContent?: string,
    customPrompt?: string,
    useContentAware: boolean = true
  ): {
    resolved: MemeVariant;
    wasRandom: boolean;
    original: MemeVariant | undefined;
    wasContentAware: boolean;
  } {
    const wasRandom = this.isRandom(variant);
    let resolved: MemeVariant;
    let wasContentAware = false;
    
    try {
      resolved = this.resolve(variant, logContent, customPrompt, useContentAware);
      wasContentAware = wasRandom && useContentAware && (!!logContent || !!customPrompt);
    } catch (error) {
      // Defensive guard: if resolution fails, use fallback
      console.warn('Error resolving variant, using fallback:', error);
      resolved = selectRandomVariantWithVariety();
      wasContentAware = false;
    }
    
    return {
      resolved,
      wasRandom,
      original: variant,
      wasContentAware,
    };
  }

  /**
   * Gets a pure random variant (no content analysis)
   * Useful for complete random automation when content analysis is not desired
   */
  static getPureRandom(): MemeVariant {
    return selectRandomVariantWithVariety();
  }
}

