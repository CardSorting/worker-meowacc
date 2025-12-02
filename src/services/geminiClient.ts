/**
 * Enhanced Gemini API Client with improved error handling, retries, and progress tracking
 * 
 * Features:
 * - Automatic retry with exponential backoff
 * - Rate limit handling
 * - Timeout management
 * - Progress tracking support
 * - Better error messages
 * 
 * Note: Requires @google/genai package to be installed
 */

// Type declaration for GoogleGenAI (if package not installed, user needs to install it)
type GoogleGenAIConstructor = new (config: { apiKey: string }) => GoogleGenAIInstance;

interface GoogleGenAIInstance {
  models: {
    generateContent(params: GenerateContentParams): Promise<GenerateContentResponse>;
    generateContentStream(params: GenerateContentParams & { config?: { thinkingConfig?: { thinkingBudget: number } } }): AsyncIterable<{ text?: string }>;
  };
}

interface GenerateContentParams {
  model: string;
  contents: {
    parts: Array<{
      inlineData?: {
        data: string;
        mimeType: string;
      };
      text?: string;
    }>;
  };
  config?: {
    thinkingConfig?: {
      thinkingBudget: number;
    };
  };
}

interface GenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: {
          data: string;
        };
        text?: string;
      }>;
    };
  }>;
  stream?: AsyncIterable<{ text?: string }>;
}

// Dynamic import to handle optional dependency
let GoogleGenAI: GoogleGenAIConstructor | null = null;

async function loadGoogleGenAI(): Promise<GoogleGenAIConstructor> {
  if (GoogleGenAI) {
    return GoogleGenAI;
  }
  
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const module = await import('@google/genai' as string);
    GoogleGenAI = (module as any).GoogleGenAI as GoogleGenAIConstructor;
    return GoogleGenAI;
  } catch (error) {
    throw new Error(
      '@google/genai package is required. Install it with: npm install @google/genai'
    );
  }
}

export interface GeminiConfig {
  apiKey: string;
  imageModel?: string;
  analysisModel?: string;
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
  rateLimitRetryDelay?: number;
}

export interface GeminiCallOptions {
  timeout?: number;
  retryOnRateLimit?: boolean;
  onProgress?: (progress: { stage: 'queued' | 'preparing' | 'calling_api' | 'processing_response' | 'finalizing'; message?: string }) => void;
}

export interface GeminiError extends Error {
  code?: string;
  status?: number;
  retryable?: boolean;
  rateLimit?: {
    retryAfter?: number;
    limit?: number;
    remaining?: number;
  };
}

export class GeminiClient {
  private ai: GoogleGenAIInstance | null = null;
  private readonly apiKey: string;
  private readonly imageModel: string;
  private readonly analysisModel: string;
  private readonly maxRetries: number;
  private readonly retryDelay: number;
  private readonly defaultTimeout: number;
  private readonly rateLimitRetryDelay: number;
  private initializationPromise: Promise<void> | null = null;

  constructor(config: GeminiConfig) {
    this.apiKey = config.apiKey;
    this.imageModel = config.imageModel || 'gemini-2.5-flash-image';
    this.analysisModel = config.analysisModel || 'gemini-3-pro-preview';
    this.maxRetries = config.maxRetries || 3;
    this.retryDelay = config.retryDelay || 1000;
    this.defaultTimeout = config.timeout || 120000; // 2 minutes default
    this.rateLimitRetryDelay = config.rateLimitRetryDelay || 5000;
  }

  /**
   * Initialize the Gemini AI client (lazy loading)
   */
  private async initialize(): Promise<void> {
    if (this.ai) {
      return;
    }

    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = (async () => {
      const GoogleGenAIClass = await loadGoogleGenAI();
      this.ai = new GoogleGenAIClass({ apiKey: this.apiKey });
    })();

    return this.initializationPromise;
  }

  /**
   * Clean base64 image string by removing metadata header
   */
  private cleanBase64Image(imageBase64: string): string {
    return imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/, '');
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
    // Rate limit errors
    if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED') {
      return true;
    }

    // Timeout errors
    if (error.code === 'ETIMEDOUT' || error.message?.includes('timeout')) {
      return true;
    }

    // Network errors
    if (
      error.code === 'ECONNRESET' ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ENOTFOUND' ||
      error.code === 'ECONNABORTED'
    ) {
      return true;
    }

    // Server errors (5xx)
    if (error.status >= 500 && error.status < 600) {
      return true;
    }

    // Service unavailable
    if (error.status === 503 || error.status === 502) {
      return true;
    }

    return false;
  }

  /**
   * Extract rate limit information from error
   */
  private extractRateLimitInfo(error: any): { retryAfter?: number; limit?: number; remaining?: number } {
    const headers = error.response?.headers || error.headers || {};
    const retryAfter = headers['retry-after'] || headers['Retry-After'];
    
    return {
      retryAfter: retryAfter ? parseInt(retryAfter, 10) : undefined,
      limit: headers['x-ratelimit-limit'] ? parseInt(headers['x-ratelimit-limit'], 10) : undefined,
      remaining: headers['x-ratelimit-remaining'] ? parseInt(headers['x-ratelimit-remaining'], 10) : undefined,
    };
  }

  /**
   * Create enhanced error from API error
   */
  private createGeminiError(error: any, _attempt: number): GeminiError {
    const geminiError = error as GeminiError;
    geminiError.retryable = this.isRetryableError(error);
    
    if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED') {
      geminiError.rateLimit = this.extractRateLimitInfo(error);
      geminiError.code = 'RATE_LIMIT_EXCEEDED';
    }

    if (error.status >= 400 && error.status < 500) {
      geminiError.code = error.code || `HTTP_${error.status}`;
    }

    return geminiError;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Execute with timeout
   */
  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutMessage: string = 'Operation timed out'
  ): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs)
      ),
    ]);
  }

  /**
   * Analyze image with enhanced error handling and retries
   */
  async analyzeImage(
    imageBase64: string,
    prompt: string = 'Analyze this image and provide a detailed description suitable for image transformation.',
    options: GeminiCallOptions = {}
  ): Promise<string> {
    await this.initialize();
    if (!this.ai) {
      throw new Error('Failed to initialize Gemini AI client');
    }

    const { timeout = this.defaultTimeout, onProgress, retryOnRateLimit = true } = options;
    const cleanBase64 = this.cleanBase64Image(imageBase64);

    let lastError: GeminiError | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (onProgress) {
          onProgress({ stage: 'calling_api', message: `Calling Gemini API (attempt ${attempt + 1}/${this.maxRetries + 1})` });
        }
        
        // Call API with timeout
        const response = await this.withTimeout(
          this.ai.models.generateContent({
            model: this.analysisModel,
            contents: {
              parts: [
                {
                  inlineData: {
                    data: cleanBase64,
                    mimeType: 'image/jpeg',
                  },
                },
                {
                  text: prompt,
                },
              ],
            },
            config: {
              thinkingConfig: { thinkingBudget: 16384 },
            },
          }),
          timeout,
          `Gemini API call timed out after ${timeout}ms`
        );

        if (onProgress) {
          onProgress({ stage: 'processing_response', message: 'Processing API response' });
        }

        // Process response
        let fullText = '';
        const parts = response.candidates?.[0]?.content?.parts;
        if (parts) {
          for (const part of parts) {
            if (part.text) {
              fullText += part.text;
            }
          }
        }

        if (onProgress) {
          onProgress({ stage: 'finalizing', message: 'Finalizing analysis' });
        }

        if (!fullText) {
          throw new Error('Empty response from Gemini API');
        }

        return fullText;
      } catch (error: any) {
        lastError = this.createGeminiError(error, attempt);

        // If not retryable, throw immediately
        if (!lastError.retryable) {
          throw lastError;
        }

        // If last attempt, throw error
        if (attempt >= this.maxRetries) {
          throw lastError;
        }

        // Handle rate limiting
        if (lastError.code === 'RATE_LIMIT_EXCEEDED' && retryOnRateLimit) {
          const retryAfter = lastError.rateLimit?.retryAfter || this.rateLimitRetryDelay;
          if (onProgress) {
            onProgress({ 
              stage: 'calling_api', 
              message: `Rate limited, retrying after ${retryAfter}ms` 
            });
          }
          await this.sleep(retryAfter);
          continue;
        }

        // Exponential backoff for other retryable errors
        const backoffDelay = this.retryDelay * Math.pow(2, attempt);
        if (onProgress) {
          onProgress({ 
            stage: 'calling_api', 
            message: `Error occurred, retrying in ${backoffDelay}ms` 
          });
        }
        await this.sleep(backoffDelay);
      }
    }

    // Should never reach here, but TypeScript needs it
    throw lastError || new Error('Unknown error in analyzeImage');
  }

  /**
   * Generate/transform image with enhanced error handling and retries
   */
  async generateImage(
    imageBase64: string,
    prompt: string,
    options: GeminiCallOptions = {}
  ): Promise<string> {
    await this.initialize();
    if (!this.ai) {
      throw new Error('Failed to initialize Gemini AI client');
    }

    const { timeout = this.defaultTimeout, onProgress, retryOnRateLimit = true } = options;
    const cleanBase64 = this.cleanBase64Image(imageBase64);

    let lastError: GeminiError | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (onProgress) {
          onProgress({ stage: 'calling_api', message: `Calling Gemini API (attempt ${attempt + 1}/${this.maxRetries + 1})` });
        }

        // Call API with timeout
        const response = await this.withTimeout(
          this.ai.models.generateContent({
            model: this.imageModel,
            contents: {
              parts: [
                {
                  inlineData: {
                    data: cleanBase64,
                    mimeType: 'image/jpeg',
                  },
                },
                {
                  text: prompt,
                },
              ],
            },
          }),
          timeout,
          `Gemini API call timed out after ${timeout}ms`
        );

        if (onProgress) {
          onProgress({ stage: 'processing_response', message: 'Processing generated image' });
        }

        // Extract image from response
        const parts = response.candidates?.[0]?.content?.parts;
        if (!parts || parts.length === 0) {
          throw new Error('No response from Gemini API');
        }

        // Find image part
        let imageData: string | null = null;
        for (const part of parts) {
          if (part.inlineData?.data) {
            imageData = part.inlineData.data;
            break;
          }
        }

        if (!imageData) {
          throw new Error('No image data in response from Gemini API');
        }

        if (onProgress) {
          onProgress({ stage: 'finalizing', message: 'Finalizing image generation' });
        }

        return imageData;
      } catch (error: any) {
        lastError = this.createGeminiError(error, attempt);

        // If not retryable, throw immediately
        if (!lastError.retryable) {
          throw lastError;
        }

        // If last attempt, throw error
        if (attempt >= this.maxRetries) {
          throw lastError;
        }

        // Handle rate limiting
        if (lastError.code === 'RATE_LIMIT_EXCEEDED' && retryOnRateLimit) {
          const retryAfter = lastError.rateLimit?.retryAfter || this.rateLimitRetryDelay;
          if (onProgress) {
            onProgress({ 
              stage: 'calling_api', 
              message: `Rate limited, retrying after ${retryAfter}ms` 
            });
          }
          await this.sleep(retryAfter);
          continue;
        }

        // Exponential backoff for other retryable errors
        const backoffDelay = this.retryDelay * Math.pow(2, attempt);
        if (onProgress) {
          onProgress({ 
            stage: 'calling_api', 
            message: `Error occurred, retrying in ${backoffDelay}ms` 
          });
        }
        await this.sleep(backoffDelay);
      }
    }

    // Should never reach here, but TypeScript needs it
    throw lastError || new Error('Unknown error in generateImage');
  }
}

/**
 * Create a Gemini client instance from environment variables
 */
export function createGeminiClient(): GeminiClient {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY or API_KEY environment variable is required');
  }

  return new GeminiClient({
    apiKey,
    imageModel: process.env.GEMINI_IMAGE_MODEL,
    analysisModel: process.env.GEMINI_ANALYSIS_MODEL,
    maxRetries: parseInt(process.env.GEMINI_MAX_RETRIES || '3', 10),
    retryDelay: parseInt(process.env.GEMINI_RETRY_DELAY || '1000', 10),
    timeout: parseInt(process.env.GEMINI_TIMEOUT || '120000', 10),
    rateLimitRetryDelay: parseInt(process.env.GEMINI_RATE_LIMIT_RETRY_DELAY || '5000', 10),
  });
}

