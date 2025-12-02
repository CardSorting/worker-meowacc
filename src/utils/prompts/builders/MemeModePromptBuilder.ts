/**
 * Meme Mode Prompt Builder
 * Builds prompts for classic golden age meme transformations
 * Refactored with separation of concerns for scalability
 * Enhanced with content-aware variant selection for automation
 */

import { BasePromptBuilder } from './BasePromptBuilder.js';
import { StyleFactory } from '../styles/factory.js';
import { MEME_ARTSTYLE } from '../styles/meme.js';
import { getMemeTemplate } from '../styles/memeTemplates.js';
import { MemeVariant } from '../types.js';
import {
  MemeVariantResolver,
  getMemeVariantDisplayName,
  getMemeTextGuidance,
  createMemeHeader,
  createMemeContentSection,
  createMemeTextSection,
  createMemeOutputSection,
  createMemeTemplateSection,
} from '../meme/index.js';

/**
 * Meme Mode Prompt Builder
 * Focused solely on building prompts using extracted concerns
 * Enhanced with content-aware selection for better automation
 */
export class MemeModePromptBuilder extends BasePromptBuilder {
  private readonly variantMetadata: {
    resolved: MemeVariant;
    wasRandom: boolean;
    original: MemeVariant | undefined;
    wasContentAware: boolean;
  };

  constructor(
    memeVariant?: MemeVariant,
    logContent?: string,
    customPrompt?: string,
    useContentAware: boolean = true
  ) {
    super();
    this.variantMetadata = MemeVariantResolver.resolveWithMetadata(
      memeVariant,
      logContent,
      customPrompt,
      useContentAware
    );
  }

  build(): string {
    this.addHeader();
    this.addTransformationSection();
    this.addMemeArtstyleSection();
    this.addMemeVariantSection();
    this.addContentSection();
    this.addMemeTextSection();
    this.addOutputSection();
    return this.combineSections();
  }

  private addHeader(): void {
    const variantName = this.getVariantDisplayName();
    const randomNote = this.variantMetadata.wasRandom
      ? (this.variantMetadata.wasContentAware ? ' (Content-Aware Random Selection)' : ' (Random Selection)')
      : '';
    const header = createMemeHeader(
      variantName,
      this.variantMetadata.wasRandom,
      randomNote
    );
    this.addSection(header);
  }

  private addTransformationSection(): void {
    const transformation = StyleFactory.getTransformation('meme');
    this.addSection(transformation);
  }

  private addMemeArtstyleSection(): void {
    this.addSection(MEME_ARTSTYLE);
  }

  private addMemeVariantSection(): void {
    if (!MemeVariantResolver.shouldUseTemplate(this.variantMetadata.resolved)) {
      return;
    }

    const template = getMemeTemplate(this.variantMetadata.resolved);
    const variantName = this.getVariantDisplayName();
    const templateSection = createMemeTemplateSection(template, variantName);
    this.addSection(templateSection);
  }

  private addContentSection(): void {
    const variantName = this.getVariantDisplayName();
    const contentSection = createMemeContentSection(variantName);
    this.addSection(contentSection);
  }

  private addMemeTextSection(): void {
    const textGuidance = getMemeTextGuidance(this.variantMetadata.resolved);
    const textSection = createMemeTextSection(textGuidance);
    this.addSection(textSection);
  }

  private addOutputSection(): void {
    const variantName = this.getVariantDisplayName();
    const outputSection = createMemeOutputSection(
      variantName,
      this.variantMetadata.wasRandom
    );
    this.addSection(outputSection);
  }

  /**
   * Gets display name for the resolved variant
   */
  private getVariantDisplayName(): string {
    const { resolved } = this.variantMetadata;
    if (resolved === MemeVariant.CLASSIC) {
      return '';
    }
    return getMemeVariantDisplayName(resolved);
  }
}
