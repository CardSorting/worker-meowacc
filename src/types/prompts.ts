// Shared type definitions for prompt enhancement
// Simplified to only support infographic mode

export type ModeType = 'infographic' | 'manga-panel' | 'meme' | 'standard';
export type InfographicVariant = 'kawaii' | 'nekomimi' | 'y2k-sparkle';
export type InfographicIntensity = 1 | 2; // 1 = subtle, 2 = overzealous storyboard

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
  variant?: InfographicVariant;
  intensity?: InfographicIntensity;
}

