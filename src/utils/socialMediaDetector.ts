/**
 * Social Media Detection Utility
 * Detects if content indicates a social media post transformation
 */

export interface SocialMediaDetectionResult {
  isSocialMedia: boolean;
  confidence: 'high' | 'medium' | 'low';
  detectedPlatforms: string[];
}

const PLATFORMS = [
  'twitter',
  'instagram',
  'facebook',
  'tiktok',
  'reddit',
  'linkedin',
  'youtube',
  'x.com',
] as const;

const STRONG_INDICATORS = [
  'social media post',
  'screencap',
  'screenshot',
  ...PLATFORMS,
] as const;

/**
 * Detects if a prompt indicates this is a social media post transformation
 */
export const detectSocialMediaFromPrompt = (prompt: string): boolean => {
  const lowerPrompt = prompt.toLowerCase();
  
  // Check for strong indicators
  const hasStrongIndicator = STRONG_INDICATORS.some(indicator => 
    lowerPrompt.includes(indicator)
  );
  
  // Context indicators (need to appear together)
  const hasPreservation = lowerPrompt.includes('preserve') || 
                         lowerPrompt.includes('maintain');
  const hasTextOrUI = lowerPrompt.includes('text') || 
                     lowerPrompt.includes('ui') ||
                     lowerPrompt.includes('button') ||
                     lowerPrompt.includes('interface');
  
  // Check for preservation context (preserve + text/ui suggests social media)
  const hasPreservationContext = hasPreservation && hasTextOrUI;
  
  return hasStrongIndicator || hasPreservationContext;
};

/**
 * Detects if analysis log content indicates a social media post
 */
export const detectSocialMediaFromLog = (logContent: string): SocialMediaDetectionResult => {
  const logLower = logContent.toLowerCase();
  
  // Check for classification markers
  const hasClassification = logLower.includes('classification') || 
                           logLower.includes('phase 1');
  
  // Check for platform mentions
  const detectedPlatforms: string[] = [];
  PLATFORMS.forEach(platform => {
    if (logLower.includes(platform)) {
      detectedPlatforms.push(platform);
    }
  });
  const hasPlatform = detectedPlatforms.length > 0 || logLower.includes('platform');
  
  // Check for social media markers
  const hasSocialMediaMarker = logLower.includes('social_media_post') ||
                               logLower.includes('social media post') ||
                               logLower.includes('screencap') ||
                               logLower.includes('screenshot');
  
  // Check for UI elements
  const hasUIElements = logLower.includes('ui element') ||
                       logLower.includes('button') ||
                       logLower.includes('engagement') ||
                       logLower.includes('profile header');
  
  // Determine if social media post
  const isSocialMedia = hasSocialMediaMarker || 
                       (hasClassification && hasPlatform) ||
                       (hasPlatform && hasUIElements);
  
  // Calculate confidence
  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (hasSocialMediaMarker && hasPlatform && hasUIElements) {
    confidence = 'high';
  } else if ((hasPlatform && hasUIElements) || hasSocialMediaMarker) {
    confidence = 'medium';
  }
  
  return {
    isSocialMedia,
    confidence,
    detectedPlatforms,
  };
};

