/**
 * Prompt Templates
 * Centralized prompt templates for different transformation scenarios
 * 
 * This module uses the factory pattern internally while maintaining
 * backward compatibility with existing exports.
 */

import { PromptFactory, EnhancementNoteFactory } from './prompts/factory.js';

// Social Media Prompts
export const SOCIAL_MEDIA_PRESERVATION_PROMPT = PromptFactory.createSocialMediaPrompt(true);
export const SOCIAL_MEDIA_DEFAULT_PROMPT = PromptFactory.createSocialMediaPrompt(true);

// Regular Image Prompts
export const REGULAR_IMAGE_ENHANCEMENT_PROMPT = PromptFactory.createRegularImagePrompt();
export const REGULAR_IMAGE_DEFAULT_PROMPT = PromptFactory.createRegularImagePrompt();

// Enhancement Notes
export const SOCIAL_MEDIA_ENHANCEMENT_NOTE = EnhancementNoteFactory.createSocialMediaNote();
export const REGULAR_IMAGE_ENHANCEMENT_NOTE = EnhancementNoteFactory.createRegularImageNote();

// Infographic Mode Prompts
export const INFOGRAPHIC_KAWAII_PROMPT = PromptFactory.createInfographicPrompt('kawaii');
export const INFOGRAPHIC_NEKOMIMI_PROMPT = PromptFactory.createInfographicPrompt('nekomimi');
export const INFOGRAPHIC_Y2K_SPARKLE_PROMPT = PromptFactory.createInfographicPrompt('y2k-sparkle');

// Manga Panel Mode Prompts
export const MANGA_PANEL_KAWAII_PROMPT = PromptFactory.createMangaPanelPrompt('kawaii');
export const MANGA_PANEL_NEKOMIMI_PROMPT = PromptFactory.createMangaPanelPrompt('nekomimi');
export const MANGA_PANEL_Y2K_SPARKLE_PROMPT = PromptFactory.createMangaPanelPrompt('y2k-sparkle');

// Meme Mode Prompt
export const MEME_MODE_PROMPT = PromptFactory.createMemePrompt();
