/**
 * Infographic Prompt Builder
 * Builds prompts for infographic transformations
 * Refactored with factory pattern and separation of concerns
 */

import { BasePromptBuilder } from './BasePromptBuilder.js';
import { InfographicVariant, InfographicIntensity } from '../../../types/prompts.js';
import { StyleFactory } from '../styles/factory.js';
import {
  createInfographicHeader,
  createCharacterQualitySection,
  createLayoutSection,
  createContentSection,
  createOutputSection,
} from '../infographic/index.js';

export class InfographicPromptBuilder extends BasePromptBuilder {
  private variant: InfographicVariant;
  private intensity: InfographicIntensity;

  constructor(variant: InfographicVariant = 'nekomimi', intensity: InfographicIntensity = 1) {
    super();
    this.variant = variant;
    this.intensity = intensity;
  }

  build(): string {
    this.addHeader();
    this.addTransformationSection();
    // Add character quality section for Level 2 before layout
    if (this.intensity === 2) {
      this.addCharacterQualitySection();
    }
    this.addLayoutSection();
    this.addAestheticSection();
    this.addContentSection();
    this.addOutputSection();
    return this.combineSections();
  }

  private addHeader(): void {
    const header = createInfographicHeader(this.variant, this.intensity);
    this.addSection(header);
  }

  private addTransformationSection(): void {
    const transformation = StyleFactory.getTransformation(this.variant);
    this.addSection(transformation);
  }

  private addCharacterQualitySection(): void {
    const qualitySection = createCharacterQualitySection();
    this.addSection(qualitySection);
  }

  private addLayoutSection(): void {
    const layoutSection = createLayoutSection(this.variant, this.intensity);
    this.addSection(layoutSection);
  }

  private addAestheticSection(): void {
    const aesthetic = StyleFactory.getAesthetic(this.variant);
    this.addSection(aesthetic);
  }

  private addContentSection(): void {
    const contentSection = createContentSection(this.variant, this.intensity);
    this.addSection(contentSection);
  }

  private addOutputSection(): void {
    const outputSection = createOutputSection(this.variant, this.intensity);
    this.addSection(outputSection);
  }
}
