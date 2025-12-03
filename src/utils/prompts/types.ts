/**
 * Type Definitions
 * Simplified to only support infographic mode
 */

import type { InfographicVariant } from '../../types/prompts.js';

/**
 * Style variant type - only infographic variants
 */
export type StyleVariant = InfographicVariant;

/**
 * Sparkle intensity levels
 */
export const SparkleIntensity = {
  STANDARD: 'standard',
  MAXIMUM: 'maximum',
} as const;

export type SparkleIntensity = typeof SparkleIntensity[keyof typeof SparkleIntensity];

/**
 * Color palette configuration
 */
export interface ColorPalette {
  readonly primary: readonly string[];
  readonly effects: readonly string[];
}

/**
 * Base style configuration interface
 */
export interface BaseStyleConfig {
  readonly name: string;
  readonly displayName: string;
  readonly transformation: string;
  readonly sparkleIntensity: SparkleIntensity;
  readonly colorPalette: ColorPalette;
}

/**
 * Standard style configuration (with aesthetic) - used for infographic
 */
export interface StandardStyleConfig extends BaseStyleConfig {
  readonly aesthetic: string;
  readonly chibiTransformation: string;
}

/**
 * Union type for style configurations - only standard (infographic) now
 */
export type StyleConfig = StandardStyleConfig;

/**
 * Type guard to check if style config has aesthetic
 */
export function hasAesthetic(config: StyleConfig): config is StandardStyleConfig {
  return 'aesthetic' in config;
}

/**
 * Prompt builder interface
 */
export interface IPromptBuilder {
  build(): string;
}

/**
 * Builder factory function type
 */
export type BuilderFactory<T extends IPromptBuilder = IPromptBuilder> = (...args: any[]) => T;

/**
 * Prompt creation options - simplified to only infographic
 */
export interface PromptOptions {
  readonly variant?: InfographicVariant;
}
