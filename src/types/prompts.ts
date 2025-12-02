// Shared type definitions for prompt enhancement
// Used by both client and backend

export type ModeType = 'standard' | 'infographic' | 'manga-panel' | 'meme';
export type InfographicVariant = 'kawaii' | 'nekomimi' | 'y2k-sparkle';
export type InfographicIntensity = 1 | 2; // 1 = subtle, 2 = overzealous storyboard

export interface MangaPanelConfig {
  mode: 'automatic' | 'manual';
  panelCount: number;
  layout: 'single' | 'vertical-strip' | 'grid' | 'dynamic';
  composition: 'close-up' | 'medium' | 'wide' | 'mixed';
  speechBubbles: boolean;
  actionLines: boolean;
  screenTones: boolean;
  variant?: InfographicVariant;
}

export interface LayoutAnalysis {
  layoutType: 'comparison' | 'timeline' | 'process' | 'hierarchical' | 'statistical' | 'narrative' | 'mixed' | 'unknown';
  detectedElements: {
    charts: boolean;
    graphs: boolean;
    tables: boolean;
    lists: boolean;
    images: boolean;
    textBlocks: number;
    numbers: number;
    icons: boolean;
  };
  complexity: 'simple' | 'moderate' | 'complex';
  recommendedStructure: {
    sections: number;
    flow: 'vertical' | 'horizontal' | 'grid' | 'radial';
    emphasis: 'visual' | 'text' | 'balanced';
  };
  confidence: number; // 0-1
}

export interface GenerateJobPayload {
  image: string; // Base64 image
  customPrompt?: string; // Raw user prompt (not enhanced)
  logContent?: string; // Analysis log from analyze step
  mode?: ModeType;
  variant?: InfographicVariant;
  intensity?: InfographicIntensity;
  mangaPanelConfig?: MangaPanelConfig;
}

