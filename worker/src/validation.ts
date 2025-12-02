/**
 * Input validation and sanitization for production security
 */

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate job message structure and content
 */
export function validateJobMessage(message: any): ValidationResult {
  const errors: string[] = [];
  
  // Check basic structure
  if (!message || typeof message !== 'object') {
    return { valid: false, errors: ['Message must be an object'] };
  }
  
  // Validate required fields
  if (!message.jobId || typeof message.jobId !== 'string') {
    errors.push('jobId is required and must be a string');
  }
  
  if (!message.type || !['analyze', 'generate'].includes(message.type)) {
    errors.push('type must be either "analyze" or "generate"');
  }
  
  if (!message.payload || typeof message.payload !== 'object') {
    errors.push('payload is required and must be an object');
  }
  
  // Validate jobId format (UUID v4)
  if (message.jobId && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(message.jobId)) {
    errors.push('jobId must be a valid UUID v4');
  }
  
  // Validate timestamp
  if (message.timestamp) {
    const timestamp = new Date(message.timestamp);
    if (isNaN(timestamp.getTime())) {
      errors.push('timestamp must be a valid ISO date string');
    }
  }
  
  // Validate payload based on type
  if (message.type === 'analyze' || message.type === 'generate') {
    if (!message.payload.image || typeof message.payload.image !== 'string') {
      errors.push('payload.image is required and must be a string');
    } else {
      // Validate base64 image format
      const base64Regex = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
      const base64OnlyRegex = /^[A-Za-z0-9+/=]+$/;
      
      if (!base64Regex.test(message.payload.image) && !base64OnlyRegex.test(message.payload.image)) {
        errors.push('payload.image must be a valid base64 encoded image');
      }
      
      // Check image size (rough estimate: base64 is ~33% larger than binary)
      const imageSize = message.payload.image.length;
      const maxSize = 10 * 1024 * 1024; // 10MB
      if (imageSize > maxSize) {
        errors.push(`Image size (${Math.round(imageSize / 1024 / 1024)}MB) exceeds maximum (10MB)`);
      }
    }
  }
  
  // Validate generate-specific fields
  if (message.type === 'generate') {
    if (message.payload.customPrompt && typeof message.payload.customPrompt !== 'string') {
      errors.push('payload.customPrompt must be a string if provided');
    }
    
    if (message.payload.mode && !['standard', 'meme', 'infographic', 'manga'].includes(message.payload.mode)) {
      errors.push('payload.mode must be one of: standard, meme, infographic, manga');
    }
    
    if (message.payload.intensity !== undefined && (typeof message.payload.intensity !== 'number' || message.payload.intensity < 0 || message.payload.intensity > 1)) {
      errors.push('payload.intensity must be a number between 0 and 1');
    }
  }
  
  // Validate correlation ID if present
  if (message.correlationId && typeof message.correlationId !== 'string') {
    errors.push('correlationId must be a string if provided');
  }
  
  // Validate idempotency key if present
  if (message.idempotencyKey && typeof message.idempotencyKey !== 'string') {
    errors.push('idempotencyKey must be a string if provided');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Sanitize string input to prevent injection attacks
 */
export function sanitizeString(input: string, maxLength: number = 10000): string {
  if (typeof input !== 'string') {
    return '';
  }
  
  // Remove null bytes and control characters (except newlines and tabs)
  let sanitized = input.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
  
  // Truncate to max length
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength);
  }
  
  return sanitized;
}

/**
 * Sanitize prompt text
 */
export function sanitizePrompt(prompt: string): string {
  return sanitizeString(prompt, 50000); // Longer limit for prompts
}

/**
 * Validate and sanitize image base64 string
 */
export function validateAndSanitizeImage(imageBase64: string): { valid: boolean; sanitized?: string; error?: string } {
  if (typeof imageBase64 !== 'string') {
    return { valid: false, error: 'Image must be a string' };
  }
  
  // Remove data URL prefix if present
  const base64Only = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/, '');
  
  // Validate base64 format
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Only)) {
    return { valid: false, error: 'Invalid base64 format' };
  }
  
  // Check size (10MB max)
  const maxSize = 10 * 1024 * 1024;
  if (base64Only.length > maxSize) {
    return { valid: false, error: `Image size exceeds maximum (${Math.round(base64Only.length / 1024 / 1024)}MB > 10MB)` };
  }
  
  return { valid: true, sanitized: base64Only };
}

