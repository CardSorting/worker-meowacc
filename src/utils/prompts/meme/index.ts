/**
 * Meme Module
 * Centralized exports for meme-related functionality
 * 
 * Dependency hierarchy (ensures no circular dependencies):
 * Layer 1: Pure utilities (no dependencies on other meme modules)
 * Layer 2: State management (depends only on Layer 1)
 * Layer 3: Weight calculation (depends on Layer 2)
 * Layer 4: Base selector (depends on Layers 1-3)
 * Layer 5: Specialized selectors (depends on Layer 4)
 * Layer 6: Resolvers (depends on Layer 5)
 * 
 * Exports are ordered to match dependency hierarchy for safe initialization.
 */

// Layer 1: Pure utilities (no dependencies on other meme modules)
export * from './weightedSelection.js';
export * from './variantRegistry.js';
export * from './textGuidance.js';
export * from './promptSections.js';

// Layer 2: State management (depends only on Layer 1)
export * from './varietyManager.js';

// Layer 3: Weight calculation (depends on Layer 2)
export * from './varietyWeights.js';

// Layer 4: Base selector (depends on Layers 1-3)
export * from './baseVariantSelector.js';

// Layer 5: Specialized selectors (depends on Layer 4)
export { selectRandomVariantWithVariety } from './randomVariantSelector.js';
export * from './contentAwareSelector.js';

// Layer 6: Resolvers (depends on Layer 5)
export * from './variantResolver.js';

