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
export * from './weightedSelection';
export * from './variantRegistry';
export * from './textGuidance';
export * from './promptSections';

// Layer 2: State management (depends only on Layer 1)
export * from './varietyManager';

// Layer 3: Weight calculation (depends on Layer 2)
export * from './varietyWeights';

// Layer 4: Base selector (depends on Layers 1-3)
export * from './baseVariantSelector';

// Layer 5: Specialized selectors (depends on Layer 4)
export { selectRandomVariantWithVariety } from './randomVariantSelector';
export * from './contentAwareSelector';

// Layer 6: Resolvers (depends on Layer 5)
export * from './variantResolver';

