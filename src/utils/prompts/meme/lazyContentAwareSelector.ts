/**
 * Content-Aware Selector Accessor
 * Provides access to content-aware selection functionality
 * 
 * Note: Direct import is used here as the module structure already prevents
 * circular dependencies. variantResolver imports from lazyContentAwareSelector,
 * which imports from contentAwareSelector, and contentAwareSelector does not
 * import back to variantResolver, breaking the cycle.
 */

import { MemeVariant } from '../types.js';
import { selectContentAwareVariant } from './contentAwareSelector.js';

/**
 * Type definition for content-aware selector module
 */
type ContentAwareSelector = {
  selectContentAwareVariant: (
    logContent?: string,
    customPrompt?: string,
    minConfidence?: number
  ) => MemeVariant;
};

// Create the selector object with the imported function
// Include defensive validation to catch initialization errors early
let contentAwareSelector: ContentAwareSelector | null = null;

function initializeContentAwareSelector(): ContentAwareSelector {
  if (!contentAwareSelector) {
    // Validate that the imported function exists and is callable
    if (typeof selectContentAwareVariant !== 'function') {
      const error = new Error(
        'selectContentAwareVariant is not a function - possible circular dependency or initialization error'
      );
      console.error('Content-aware selector initialization error:', error);
      // Provide a safe fallback that returns a default variant
      // This prevents the app from crashing but logs the error for debugging
      contentAwareSelector = {
        selectContentAwareVariant: () => {
          console.warn('Using fallback variant selection due to initialization error');
          return 'classic' as MemeVariant;
        },
      };
    } else {
      // Normal initialization - function is valid
      contentAwareSelector = {
        selectContentAwareVariant,
      };
    }
  }
  return contentAwareSelector;
}

// Initialize immediately with error handling
try {
  initializeContentAwareSelector();
} catch (error) {
  console.error('Error during content-aware selector initialization:', error);
  // Ensure we have a fallback even if initialization throws
  if (!contentAwareSelector) {
    contentAwareSelector = {
      selectContentAwareVariant: () => 'classic' as MemeVariant,
    };
  }
}

/**
 * Gets the content-aware selector module
 * Direct import is safe here as there's no circular dependency
 * Includes defensive guards for initialization errors
 */
export function getContentAwareSelector(): ContentAwareSelector {
  // Double-check initialization on each access as a safety measure
  if (!contentAwareSelector) {
    return initializeContentAwareSelector();
  }
  return contentAwareSelector;
}

