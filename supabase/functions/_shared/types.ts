/**
 * Shared types for Edge Functions
 */

export interface JobPayload {
  jobId: string;
  payload: any;
}

export interface AnalyzeJobPayload {
  image: string;
}

export interface GenerateJobPayload {
  image: string;
  customPrompt?: string;
  logContent?: string;
  mode?: 'standard' | 'infographic' | 'manga-panel' | 'meme';
  variant?: string;
  intensity?: number;
  mangaPanelConfig?: any;
}

export interface JobResult {
  success: boolean;
  jobId: string;
  result?: any;
  error?: string;
}

