/**
 * Production-Ready Cloud Run Worker Service for Processing AI Jobs
 * 
 * Enhanced with:
 * - Configuration management with validation
 * - Enhanced metrics and observability
 * - Input validation and sanitization
 * - Improved error handling with circuit breakers
 * - Better resource management
 * - Production-grade logging and monitoring
 * 
 * Cloud Run Requirements:
 * - Must listen on PORT environment variable (default 8080)
 * - Must handle SIGTERM for graceful shutdown
 * - Should have /health endpoint for health checks
 * - Configure with min-instances > 0 to keep workers running
 */

import express, { Request, Response } from 'express';
import { rabbitMQ, JobMessage } from '../../src/services/rabbitmq.js';
import { jobStatus } from '../../src/services/jobStatus.js';
import { isDuplicate, markProcessed } from '../../src/services/idempotency.js';
import { createGeminiClient, GeminiClient } from '../../src/services/geminiClient.js';
import { enhancePrompt } from '../../src/utils/promptEnhancer.js';
import { analyzeLayout } from '../../src/utils/layoutAnalyzer.js';
import { GenerateJobPayload } from '../../src/types/prompts.js';
import * as amqp from 'amqplib';
import { getConfig, WorkerConfig } from './config.js';
import { metrics } from './metrics.js';
import { validateJobMessage, sanitizePrompt, validateAndSanitizeImage } from './validation.js';
import { extractMessageMetadata, ensureJobExists, verifyRedisUpdate, setLogger } from './alignment.js';
import { tracing } from './tracing.js';

// Pre-flight optimization: Early configuration validation
// Fail fast if configuration is invalid (before any connections)
let config: WorkerConfig;
try {
  config = getConfig();
  // Additional pre-flight validation
  if (!config.gemini.apiKey || config.gemini.apiKey.length === 0) {
    throw new Error('GEMINI_API_KEY is required but not set');
  }
  if (!config.rabbitMQ.url || config.rabbitMQ.url.length === 0) {
    throw new Error('CLOUDAMQP_URL is required but not set');
  }
  if (config.redis.enabled && (!config.redis.url || config.redis.url.length === 0)) {
    throw new Error('REDIS_URL is required but not set (or set REDIS_ENABLED=false)');
  }
  // Log successful validation (pre-flight optimization)
  console.log(JSON.stringify({
    severity: 'INFO',
    message: 'Configuration validated successfully',
    timestamp: new Date().toISOString(),
    service: 'meowacc-worker',
    config: {
      port: config.port,
      nodeEnv: config.nodeEnv,
      rabbitMQ: { url: '***', prefetch: config.rabbitMQ.prefetch },
      redis: { enabled: config.redis.enabled, url: config.redis.enabled ? '***' : 'disabled' },
      gemini: { apiKey: '***', imageModel: config.gemini.imageModel },
    },
  }));
} catch (error: any) {
  console.error(JSON.stringify({
    severity: 'CRITICAL',
    message: 'Configuration validation failed',
    timestamp: new Date().toISOString(),
    service: 'meowacc-worker',
    error: error.message,
    stack: error.stack,
  }));
  process.exit(1);
}

// Initialize Gemini client with configuration
const geminiClient = createGeminiClient();

// Express app for health checks (Cloud Run requirement)
const app = express();
app.use(express.json({ limit: '10mb' })); // Limit request size

// Service health state
let isShuttingDown = false;
let isReady = false;
let isStarted = false; // Startup state (pre-flight)
let activeConsumers: string[] = [];
let healthCheckInterval: NodeJS.Timeout | null = null;

// Pre-flight connection state
let preflightConnections: {
  rabbitMQ: Promise<void> | null;
  redis: Promise<void> | null;
} = {
  rabbitMQ: null,
  redis: null,
};

// Enhanced structured logging utility with log level filtering
interface LogEntry {
  severity: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: string;
  timestamp: string;
  service: string;
  [key: string]: any;
}

const LOG_LEVELS: Record<string, number> = {
  DEBUG: 0,
  INFO: 1,
  WARNING: 2,
  ERROR: 3,
  CRITICAL: 4,
};

const currentLogLevel = LOG_LEVELS[config.monitoring.logLevel] || LOG_LEVELS.INFO;

const log = {
  debug: (message: string, meta?: Record<string, any>) => {
    if (currentLogLevel <= LOG_LEVELS.DEBUG) {
      writeLog('DEBUG', message, meta);
    }
  },
  info: (message: string, meta?: Record<string, any>) => {
    if (currentLogLevel <= LOG_LEVELS.INFO) {
      writeLog('INFO', message, meta);
    }
  },
  warning: (message: string, meta?: Record<string, any>) => {
    if (currentLogLevel <= LOG_LEVELS.WARNING) {
      writeLog('WARNING', message, meta);
    }
  },
  error: (message: string, meta?: Record<string, any>) => {
    if (currentLogLevel <= LOG_LEVELS.ERROR) {
      writeLog('ERROR', message, meta);
    }
  },
  critical: (message: string, meta?: Record<string, any>) => {
    writeLog('CRITICAL', message, meta); // Always log critical
  },
};

function writeLog(severity: LogEntry['severity'], message: string, meta?: Record<string, any>) {
  const entry: LogEntry = {
    severity,
    message,
    timestamp: new Date().toISOString(),
    service: 'meowacc-worker',
    ...(meta && meta),
  };
  
  // Cloud Run expects structured JSON logs
  console.log(JSON.stringify(entry));
}

/**
 * Process image analysis job with Gemini API
 * Enhanced with validation, metrics, and error handling
 */
async function processAnalyzeJob(
  message: JobMessage,
  gemini: GeminiClient,
  jobId: string
): Promise<any> {
  const { payload } = message;
  const startTime = Date.now();
  
  // Validate and sanitize input
  if (!payload.image) {
    throw new Error('Image is required for analysis');
  }

  // Validate and sanitize image
  const imageValidation = validateAndSanitizeImage(payload.image);
  if (!imageValidation.valid) {
    throw new Error(`Invalid image: ${imageValidation.error}`);
  }

  // Sanitize prompt if provided
  const prompt = payload.prompt 
    ? sanitizePrompt(payload.prompt)
    : 'Analyze this image and provide a detailed description suitable for image transformation.';

  // Update progress: preparing
  await jobStatus.updateProgress(jobId, {
    stage: 'preparing',
    progress: 10,
    message: 'Preparing image for analysis',
  });

  const apiStartTime = Date.now();
  let apiSuccess = false;
  let apiLatency = 0;
  let rateLimited = false;

  try {
    // Call Gemini API with progress tracking
    const analysis = await gemini.analyzeImage(
      imageValidation.sanitized!,
      prompt,
      {
        onProgress: async (progress) => {
          // Update progress based on stage
          let progressPercent = 10;
          if (progress.stage === 'calling_api') {
            progressPercent = 30;
          } else if (progress.stage === 'processing_response') {
            progressPercent = 70;
          } else if (progress.stage === 'finalizing') {
            progressPercent = 90;
          }

          await jobStatus.updateProgress(jobId, {
            stage: progress.stage as any,
            progress: progressPercent,
            message: progress.message,
          });
        },
      }
    );

    apiLatency = Date.now() - apiStartTime;
    apiSuccess = true;

    // Record API metrics
    metrics.recordApiCall(apiSuccess, apiLatency, rateLimited);

    await jobStatus.recordApiCallDuration(jobId, apiLatency);

    // Update progress: completed
    await jobStatus.updateProgress(jobId, {
      stage: 'finalizing',
      progress: 100,
      message: 'Analysis completed',
    });

    const processingTime = Date.now() - startTime;
    metrics.recordJobComplete('analyze', processingTime, true);

    const result = {
      analysis,
      confidence: 0.95,
      processedAt: new Date().toISOString(),
      apiCallDuration: apiLatency,
    };
    
    return result;
  } catch (error: any) {
    apiLatency = Date.now() - apiStartTime;
    rateLimited = error.code === 'RATE_LIMIT_EXCEEDED' || error.status === 429;
    metrics.recordApiCall(false, apiLatency, rateLimited);
    throw error;
  }
}

/**
 * Process image generation job with Gemini API
 * Enhanced with validation, metrics, and error handling
 */
async function processGenerateJob(
  message: JobMessage,
  gemini: GeminiClient,
  jobId: string
): Promise<any> {
  const { payload } = message;
  const startTime = Date.now();
  
  // Validate new payload structure
  const generatePayload = payload as GenerateJobPayload;
  if (!generatePayload.image) {
    throw new Error('Image is required for generation');
  }
  
  // Validate and sanitize image
  const imageValidation = validateAndSanitizeImage(generatePayload.image);
  if (!imageValidation.valid) {
    throw new Error(`Invalid image: ${imageValidation.error}`);
  }
  
  // Extract and sanitize raw inputs
  const {
    customPrompt,
    logContent,
    mode = 'standard',
    variant,
    intensity,
    mangaPanelConfig,
  } = generatePayload;
  
  // Sanitize inputs
  const sanitizedPrompt = customPrompt ? sanitizePrompt(customPrompt) : undefined;
  const sanitizedLogContent = logContent ? sanitizePrompt(logContent) : undefined;
  
  // Perform layout analysis if needed (for infographic mode)
  let layoutAnalysis;
  if (mode === 'infographic' && sanitizedLogContent) {
    layoutAnalysis = analyzeLayout(sanitizedLogContent, sanitizedPrompt);
  }
  
  // Enhance prompt server-side
  const enhancedPrompt = enhancePrompt({
    customPrompt: sanitizedPrompt,
    logContent: sanitizedLogContent,
    mode,
    variant,
    layoutAnalysis,
    mangaPanelConfig,
    intensity,
  });

  // Update progress: preparing
  await jobStatus.updateProgress(jobId, {
    stage: 'preparing',
    progress: 10,
    message: 'Preparing image for generation',
  });

  const apiStartTime = Date.now();
  let apiSuccess = false;
  let apiLatency = 0;
  let rateLimited = false;

  try {
    // Call Gemini API with enhanced prompt
    const generatedImage = await gemini.generateImage(
      imageValidation.sanitized!,
      enhancedPrompt,
      {
        onProgress: async (progress) => {
          // Update progress based on stage
          let progressPercent = 10;
          if (progress.stage === 'calling_api') {
            progressPercent = 30;
          } else if (progress.stage === 'processing_response') {
            progressPercent = 70;
          } else if (progress.stage === 'finalizing') {
            progressPercent = 90;
          }

          await jobStatus.updateProgress(jobId, {
            stage: progress.stage as any,
            progress: progressPercent,
            message: progress.message,
          });
        },
      }
    );

    apiLatency = Date.now() - apiStartTime;
    apiSuccess = true;

    // Record API metrics
    metrics.recordApiCall(apiSuccess, apiLatency, rateLimited);

    await jobStatus.recordApiCallDuration(jobId, apiLatency);

    // Update progress: completed
    await jobStatus.updateProgress(jobId, {
      stage: 'finalizing',
      progress: 100,
      message: 'Image generation completed',
    });

    const processingTime = Date.now() - startTime;
    metrics.recordJobComplete('generate', processingTime, true);

    const result = {
      image: generatedImage,
      generatedAt: new Date().toISOString(),
      apiCallDuration: apiLatency,
    };
    
    return result;
  } catch (error: any) {
    apiLatency = Date.now() - apiStartTime;
    rateLimited = error.code === 'RATE_LIMIT_EXCEEDED' || error.status === 429;
    metrics.recordApiCall(false, apiLatency, rateLimited);
    throw error;
  }
}

/**
 * Categorize error for better handling and observability
 */
function categorizeError(error: any): 'network' | 'rate_limit' | 'timeout' | 'validation' | 'authentication' | 'server_error' | 'unknown' {
  // Network errors
  if (
    error.code === 'ETIMEDOUT' ||
    error.code === 'ECONNRESET' ||
    error.code === 'ECONNREFUSED' ||
    error.code === 'ENOTFOUND' ||
    error.code === 'ECONNABORTED'
  ) {
    return 'network';
  }

  // Rate limit errors
  if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED') {
    return 'rate_limit';
  }

  // Timeout errors
  if (error.code === 'ETIMEDOUT' || error.message?.includes('timeout')) {
    return 'timeout';
  }

  // Validation errors
  if (error.status === 400 || error.name === 'ValidationError') {
    return 'validation';
  }

  // Authentication errors
  if (error.status === 401 || error.status === 403) {
    return 'authentication';
  }

  // Server errors
  if (error.status >= 500 || error.status === 502 || error.status === 503) {
    return 'server_error';
  }

  return 'unknown';
}

/**
 * Check if error is retryable
 * Enhanced with better categorization
 */
function isRetryableError(error: any): boolean {
  const category = categorizeError(error);
  
  // Always retry network, rate limit, timeout, and server errors
  if (['network', 'rate_limit', 'timeout', 'server_error'].includes(category)) {
    return true;
  }

  // Never retry validation or authentication errors
  if (['validation', 'authentication'].includes(category)) {
    return false;
  }

  // Retry on specific HTTP status codes
  if (error.status === 429 || error.status === 503 || error.status === 502) {
    return true;
  }

  // Don't retry on client errors (4xx except 429)
  if (error.status >= 400 && error.status < 500 && error.status !== 429) {
    return false;
  }

  // Default: retry on unknown errors (could be transient)
  return true;
}

/**
 * Enhanced message handler aligned with backend Redis/RabbitMQ patterns
 * - Uses processWithLock() for distributed locking (same as backend)
 * - Verifies Redis updates before completion (aligned with RabbitMQ service)
 * - Handles missing jobs by creating them (aligned with jobStatus.processWithLock)
 * - Tracks correlation IDs and message IDs (aligned with backend)
 * - Uses optimistic locking with version numbers (aligned with jobStatus)
 * - Enhanced with exponential backoff retry and better error recovery
 */
async function handleJobMessage(
  message: JobMessage,
  rawMessage: amqp.ConsumeMessage
): Promise<void> {
  const { jobId, idempotencyKey, correlationId, type } = message;
  const startTime = Date.now();
  
  // Extract message metadata for tracking (aligned with backend)
  const messageId = rawMessage.properties.messageId || rawMessage.properties.headers?.['x-message-id'];
  const deliveryTag = rawMessage.fields.deliveryTag;

  // Create trace context for distributed tracing
  const traceContext = tracing.createTraceContext(correlationId, jobId, messageId);
  const spanId: string | undefined = config.worker.enableTracing 
    ? tracing.startSpan(`process.${type}`, traceContext, { 
        type, 
        jobId, 
        correlationId: correlationId || '', 
        messageId: messageId || '' 
      })
    : undefined;

  // Validate message structure if enabled
  if (config.security.enableInputValidation) {
    const validation = validateJobMessage(message);
    if (!validation.valid) {
      const error = new Error(`Invalid message: ${validation.errors.join(', ')}`);
      log.error('Message validation failed', { 
        jobId, 
        errors: validation.errors,
        correlationId,
        messageId,
      });
      metrics.recordError(error, jobId, 'ValidationError', 'INVALID_MESSAGE');
      throw error;
    }
  }

  try {
    // Record job start
    metrics.recordJobStart(type, jobId);

    // Log with correlation ID and message ID for tracking (aligned with backend)
    log.info('Processing job', { 
      jobId, 
      correlationId, 
      messageId,
      deliveryTag,
      type,
    });

    // Optional: Check for duplicate using idempotency key
    // This is an additional safety check (aligned with backend pattern)
    if (idempotencyKey) {
      const duplicate = await isDuplicate(idempotencyKey);
      if (duplicate) {
        log.info('Duplicate detected, skipping', { jobId, correlationId, messageId });
        metrics.recordJobComplete(type, Date.now() - startTime, true, jobId);
        // Message already processed, acknowledge
        return;
      }
    }

    // Extract message metadata (aligned with backend pattern)
    const messageMetadata = extractMessageMetadata(message, rawMessage);
    
    // Ensure job exists in Redis (aligned with backend ensureJobExists pattern)
    // This handles cases where RabbitMQ message exists but Redis entry was lost
    // Enhanced with retry logic for transient failures
    let retryAttempt = 0;
    const maxRetries = 3;
    while (retryAttempt <= maxRetries) {
      try {
        await ensureJobExists(jobId, message, messageMetadata);
        break;
      } catch (error: any) {
        retryAttempt++;
        if (retryAttempt > maxRetries) {
          log.error('Failed to ensure job exists after retries', {
            jobId,
            correlationId,
            messageId,
            attempts: retryAttempt,
            error: error.message,
          });
          throw error;
        }
        // Exponential backoff with jitter
        const delay = Math.min(100 * Math.pow(2, retryAttempt - 1) + Math.random() * 50, 1000);
        log.warning('Retrying ensureJobExists', {
          jobId,
          attempt: retryAttempt,
          delay: `${delay}ms`,
        });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    // Process job with distributed lock (aligned with backend processWithLock pattern)
    // This automatically handles:
    // - Job creation if missing (aligned with jobStatus.processWithLock)
    // - Optimistic locking with version numbers (aligned with jobStatus)
    // - Status updates with verification (aligned with jobStatus)
    const processingPromise = jobStatus.processWithLock(jobId, async (job) => {
      log.info('Lock acquired, processing job', { 
        jobId, 
        correlationId, 
        messageId,
        currentStatus: job.status,
        version: job.version,
      });

      // Check if job is already completed (idempotent processing)
      // Aligned with backend: allow idempotent processing
      if (job.status === 'completed') {
        log.info('Job already completed, skipping', { jobId, correlationId, messageId });
        return job.result; // Return existing result
      }

      // Update job metadata if not set (aligned with backend metadata tracking)
      // Note: ensureJobExists already handles this, but we ensure it here too
      if (!job.messageId && messageMetadata.messageId) {
        await jobStatus.update(jobId, { 
          messageId: messageMetadata.messageId, 
          deliveryTag: messageMetadata.deliveryTag 
        });
      }
      if (!job.correlationId && messageMetadata.correlationId) {
        await jobStatus.update(jobId, { correlationId: messageMetadata.correlationId });
      }

      // Update progress: queued -> processing
      await jobStatus.updateProgress(jobId, {
        stage: 'queued',
        progress: 5,
        message: 'Job queued and ready to process',
      });

      // Process based on job type with timeout
      let result: any;
      const processingTimeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Job processing timeout')), config.worker.maxProcessingTime);
      });

      try {
        if (type === 'analyze') {
          result = await Promise.race([
            processAnalyzeJob(message, geminiClient, jobId),
            processingTimeout,
          ]);
        } else if (type === 'generate') {
          result = await Promise.race([
            processGenerateJob(message, geminiClient, jobId),
            processingTimeout,
          ]);
        } else {
          throw new Error(`Unknown job type: ${type}`);
        }
      } catch (timeoutError: any) {
        if (timeoutError.message === 'Job processing timeout') {
          throw new Error(`Job processing exceeded maximum time (${config.worker.maxProcessingTime}ms)`);
        }
        throw timeoutError;
      }

      // Update job status to completed
      // Aligned with backend: setStatus ensures Redis update completes
      // Enhanced with retry logic for transient Redis failures
      let statusUpdateSuccess = false;
      let statusRetryAttempt = 0;
      const maxStatusRetries = 3;
      while (!statusUpdateSuccess && statusRetryAttempt <= maxStatusRetries) {
        try {
          await jobStatus.setStatus(jobId, 'completed', result);
          statusUpdateSuccess = true;
        } catch (statusError: any) {
          statusRetryAttempt++;
          if (statusRetryAttempt > maxStatusRetries) {
            log.error('Failed to update job status after retries', {
              jobId,
              correlationId,
              messageId,
              attempts: statusRetryAttempt,
              error: statusError.message,
            });
            throw statusError;
          }
          // Exponential backoff with jitter
          const delay = Math.min(50 * Math.pow(2, statusRetryAttempt - 1) + Math.random() * 25, 500);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      // Mark as processed for idempotency (aligned with backend pattern)
      // Enhanced with error handling - don't fail if idempotency marking fails
      if (idempotencyKey) {
        try {
          await markProcessed(idempotencyKey);
        } catch (idempError: any) {
          log.warning('Failed to mark job as processed for idempotency', {
            jobId,
            correlationId,
            messageId,
            error: idempError.message,
            note: 'Job processing succeeded, but idempotency marking failed',
          });
          // Don't throw - job processing succeeded
        }
      }

      log.info('Job completed successfully', { 
        jobId, 
        correlationId, 
        messageId,
        processingTime: `${Date.now() - startTime}ms`,
      });
      
      return result;
    });

    await processingPromise;

    // Verify Redis update completed (aligned with RabbitMQ service processMessage pattern)
    // This ensures Redis and RabbitMQ are in sync before acknowledging
    // Aligned with backend: verify Redis update before acknowledging message
    // Enhanced with multiple verification attempts and exponential backoff
    // NOTE: The RabbitMQ service also performs verification in processMessage()
    // This is an additional verification layer for extra safety
    let redisUpdateVerified = false;
    let verificationAttempt = 0;
    const maxVerificationAttempts = 5;
    const verificationTimeout = 1000; // 1 second total timeout
    
    while (!redisUpdateVerified && verificationAttempt < maxVerificationAttempts) {
      const attemptStartTime = Date.now();
      try {
        redisUpdateVerified = await verifyRedisUpdate(jobId, 'completed', 200);
        
        if (redisUpdateVerified) {
          break;
        }
      } catch (verifyError: any) {
        log.warning('Redis verification attempt failed', {
          jobId,
          correlationId,
          messageId,
          attempt: verificationAttempt + 1,
          error: verifyError.message,
        });
      }
      
      verificationAttempt++;
      if (verificationAttempt < maxVerificationAttempts) {
        // Exponential backoff with jitter
        const delay = Math.min(50 * Math.pow(2, verificationAttempt - 1) + Math.random() * 25, 200);
        const elapsed = Date.now() - attemptStartTime;
        if (elapsed + delay < verificationTimeout) {
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          break; // Timeout exceeded
        }
      }
    }
    
    if (!redisUpdateVerified) {
      log.warning('Redis update verification incomplete after multiple attempts', {
        jobId,
        correlationId,
        messageId,
        attempts: verificationAttempt,
        note: 'Job processing completed but Redis status verification timed out. RabbitMQ service will also verify.',
      });
      // Don't throw - let RabbitMQ service handle final verification
      // This is a best-effort verification, the RabbitMQ service has the final say
    }

    const processingTime = Date.now() - startTime;
    metrics.recordJobComplete(type, processingTime, true, jobId);

    // Log success with verification status (aligned with backend logging pattern)
    log.info('Job processing completed', {
      jobId,
      correlationId,
      messageId,
      processingTime: `${processingTime}ms`,
      redisUpdateVerified,
      verificationAttempts: verificationAttempt,
    });

    // End tracing span if enabled
    if (spanId && config.worker.enableTracing) {
      tracing.endSpan(spanId, {
        success: true,
        processingTime,
        redisUpdateVerified,
      });
    }

  } catch (error: any) {
    const processingTime = Date.now() - startTime;
    
    // Record error metrics with enhanced categorization
    const errorType = error.name || 'UnknownError';
    const errorCode = error.code || error.status || 'UNKNOWN';
    const errorCategory = categorizeError(error);
    metrics.recordError(error, jobId, errorType, String(errorCode), errorCategory);
    metrics.recordJobComplete(type, processingTime, false, jobId);
    
    // Log error with enhanced categorization for better observability
    log.error('Job processing failed', { 
      jobId, 
      error: error.message,
      errorType,
      errorCode,
      errorCategory,
      correlationId,
      messageId,
      processingTime: `${processingTime}ms`,
      stack: config.monitoring.logLevel === 'DEBUG' ? error.stack : undefined,
    });

    // Update progress to show error (aligned with backend error handling)
    // Enhanced with retry logic for transient failures
    let progressUpdateSuccess = false;
    let progressRetryAttempt = 0;
    const maxProgressRetries = 2;
    while (!progressUpdateSuccess && progressRetryAttempt <= maxProgressRetries) {
      try {
        await jobStatus.updateProgress(jobId, {
          stage: 'finalizing',
          progress: 0,
          message: `Error: ${error.message}`,
        });
        progressUpdateSuccess = true;
      } catch (progressError: any) {
        progressRetryAttempt++;
        if (progressRetryAttempt > maxProgressRetries) {
          log.warning('Failed to update progress after error', {
            jobId,
            correlationId,
            messageId,
            error: progressError.message,
          });
          // Don't throw - original error is more important
        } else {
          await new Promise(resolve => setTimeout(resolve, 50 * progressRetryAttempt));
        }
      }
    }

    // Increment retry count (aligned with backend retry pattern)
    // Enhanced with error handling
    try {
      await jobStatus.incrementRetryCount(jobId);
    } catch (retryError: any) {
      log.warning('Failed to increment retry count', {
        jobId,
        correlationId,
        messageId,
        error: retryError.message,
      });
      // Don't throw - continue with retry logic
    }

    // Enhanced error categorization and retry logic (aligned with backend)
    const isRetryable = isRetryableError(error);
    const messageRetryCount = (rawMessage.properties.headers?.['x-retry-count'] || 0) as number;
    const maxRetries = config.rabbitMQ.maxRetries;

    // Use errorCategory from above (already calculated)
    
    // Check if error is from Gemini API and has retryable flag
    const geminiRetryable = error.retryable !== false && (
      error.code === 'RATE_LIMIT_EXCEEDED' ||
      error.code === 'ETIMEDOUT' ||
      error.status >= 500
    );

    // Enhanced retry decision logic
    const shouldRetry = (isRetryable || geminiRetryable) && 
                        messageRetryCount < maxRetries &&
                        errorCategory !== 'validation' &&
                        errorCategory !== 'authentication';

    if (shouldRetry) {
      metrics.recordJobRetry();
      log.info('Retryable error, will requeue', { 
        jobId,
        messageRetryCount: messageRetryCount + 1,
        maxRetries,
        correlationId,
        messageId,
        errorCategory,
        errorType: error.name || 'Unknown',
      });
      // Don't acknowledge - let RabbitMQ handle requeue (aligned with backend)
      throw error; // Throw to trigger RabbitMQ retry logic
    } else {
      const reason = !isRetryable && !geminiRetryable 
        ? 'non-retryable error'
        : messageRetryCount >= maxRetries
        ? 'max retries exceeded'
        : 'error category prevents retry';
      
      log.error('Error will be sent to DLQ', {
        jobId,
        messageRetryCount,
        maxRetries,
        errorCode: error.code,
        errorStatus: error.status,
        errorCategory,
        errorType: error.name || 'Unknown',
        reason,
        correlationId,
        messageId,
      });
      // Don't acknowledge - will go to DLQ (aligned with backend)
      throw error;
    }
    
    // End tracing span if enabled (even on error)
    if (spanId && config.worker.enableTracing) {
      try {
        tracing.endSpan(spanId as string, {
          success: false,
          processingTime: Date.now() - startTime,
        });
      } catch (traceError) {
        // Ignore tracing errors
      }
    }
  }
}

/**
 * Pre-initialize connections for faster startup (pre-flight optimization)
 * This establishes connections before workers start consuming
 */
async function preInitializeConnections(): Promise<void> {
  log.info('Pre-initializing connections for fast startup');
  
  const startTime = Date.now();
  
  // Pre-connect to RabbitMQ (non-blocking, but track promise)
  preflightConnections.rabbitMQ = (async () => {
    try {
      await rabbitMQ.connect();
      log.info('RabbitMQ pre-initialized', {
        latency: `${Date.now() - startTime}ms`,
      });
    } catch (error: any) {
      log.warning('RabbitMQ pre-initialization failed', {
        error: error.message,
        note: 'Will retry during worker startup',
      });
    }
  })();
  
  // Pre-connect to Redis (non-blocking, but track promise)
  preflightConnections.redis = (async () => {
    try {
      const { RedisService } = await import('../../src/services/idempotency.js');
      // Trigger connection by checking health (this ensures connection is established)
      await RedisService.isHealthy();
      log.info('Redis pre-initialized', {
        latency: `${Date.now() - startTime}ms`,
      });
    } catch (error: any) {
      log.warning('Redis pre-initialization failed', {
        error: error.message,
        note: 'Will retry during worker startup',
      });
    }
  })();
  
  // Wait for both connections with timeout (don't block startup)
  try {
    await Promise.race([
      Promise.all([
        preflightConnections.rabbitMQ,
        preflightConnections.redis,
      ]),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Pre-initialization timeout')), 10000)
      ),
    ]);
    log.info('All connections pre-initialized', {
      totalLatency: `${Date.now() - startTime}ms`,
    });
  } catch (error: any) {
    log.warning('Pre-initialization timeout or error', {
      error: error.message,
      note: 'Connections will be established lazily during worker startup',
    });
  }
}

/**
 * Start worker for analyze queue with configuration-based settings
 */
async function startAnalyzeWorker(): Promise<void> {
  log.info('Starting analyze worker', {
    prefetch: config.rabbitMQ.prefetch.analyze,
    concurrency: config.rabbitMQ.concurrency.analyze,
  });

  // Ensure RabbitMQ is connected (may already be from pre-initialization)
  if (preflightConnections.rabbitMQ) {
    try {
      await preflightConnections.rabbitMQ;
    } catch {
      // Pre-initialization failed, connect now
      await rabbitMQ.connect();
    }
  } else {
    await rabbitMQ.connect();
  }

  // Start consuming with configuration-based settings
  const consumerTag = await rabbitMQ.consume(
    'ai.analyze',
    handleJobMessage,
    {
      prefetch: config.rabbitMQ.prefetch.analyze,
      concurrency: config.rabbitMQ.concurrency.analyze,
      maxRetries: config.rabbitMQ.maxRetries,
      retryDelay: config.rabbitMQ.retryDelay,
      retryBackoff: config.rabbitMQ.retryBackoff,
      autoAck: false,     // Manual acknowledgment (recommended)
    }
  );

  activeConsumers.push(consumerTag);
  log.info('Analyze worker started', { consumerTag });
}

/**
 * Start worker for generate queue with configuration-based settings
 */
async function startGenerateWorker(): Promise<void> {
  log.info('Starting generate worker', {
    prefetch: config.rabbitMQ.prefetch.generate,
    concurrency: config.rabbitMQ.concurrency.generate,
  });

  // Ensure RabbitMQ is connected (may already be from pre-initialization)
  if (preflightConnections.rabbitMQ) {
    try {
      await preflightConnections.rabbitMQ;
    } catch {
      // Pre-initialization failed, connect now
      await rabbitMQ.connect();
    }
  } else {
    await rabbitMQ.connect();
  }

  // Start consuming with configuration-based settings
  const consumerTag = await rabbitMQ.consume(
    'ai.generate',
    handleJobMessage,
    {
      prefetch: config.rabbitMQ.prefetch.generate,
      concurrency: config.rabbitMQ.concurrency.generate,
      maxRetries: config.rabbitMQ.maxRetries,
      retryDelay: config.rabbitMQ.retryDelay * 2, // Longer delay for generation
      retryBackoff: config.rabbitMQ.retryBackoff,
      autoAck: false,     // Manual acknowledgment (recommended)
    }
  );

  activeConsumers.push(consumerTag);
  log.info('Generate worker started', { consumerTag });
}

/**
 * Start all workers with pre-flight optimizations
 */
async function startWorkers(): Promise<void> {
  try {
    // Mark as started (for startup probe)
    isStarted = true;
    
    // Pre-initialize connections for faster startup
    await preInitializeConnections();
    
    // Start both workers
    await Promise.all([
      startAnalyzeWorker(),
      startGenerateWorker(),
    ]);

    isReady = true;
    log.info('All workers started successfully', { 
      activeConsumers: activeConsumers.length,
      startupTime: `${process.uptime() * 1000}ms`,
    });
  } catch (error: any) {
    log.critical('Failed to start workers', { error: error.message });
    process.exit(1);
  }
}

// Health check endpoints (required for Cloud Run)
// Liveness probe - indicates the container is running
app.get('/health', (_req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    service: 'meowacc-worker',
  });
});

// Startup probe - indicates the service has started (pre-flight check)
// This is separate from readiness and should be fast
app.get('/startup', async (_req: Request, res: Response) => {
  if (isShuttingDown) {
    res.status(503).json({
      status: 'shutting_down',
      timestamp: new Date().toISOString(),
    });
    return;
  }
  
  if (isStarted) {
    res.json({
      status: 'started',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
    return;
  }
  
  // Fast startup check - just verify process is initializing
  res.status(503).json({
    status: 'starting',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Readiness probe - indicates the service is ready to accept traffic
// Optimized for Cloud Run pre-flight checks with fast timeouts
app.get('/ready', async (_req: Request, res: Response) => {
  if (isShuttingDown) {
    log.warning('Service is shutting down');
    res.status(503).json({
      status: 'shutting_down',
      timestamp: new Date().toISOString(),
    });
    return;
  }
  
  if (!isReady) {
    log.warning('Service is not ready');
    res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
    });
    return;
  }
  
  // Optimized health checks with fast timeouts for pre-flight
  // Cloud Run expects readiness checks to be fast (< 1s ideally)
  const checks: Record<string, { status: string; latency?: number; error?: string }> = {};
  let allHealthy = true;
  const healthCheckTimeout = 2000; // 2 second timeout for pre-flight (reduced from 5s)

  // Check RabbitMQ connection with timeout
  try {
    const rabbitMQCheckStart = Date.now();
    const isRabbitMQHealthy = await Promise.race([
      rabbitMQ.isConnectionHealthy(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), healthCheckTimeout)),
    ]);
    const rabbitMQLatency = Date.now() - rabbitMQCheckStart;
    checks.rabbitmq = {
      status: isRabbitMQHealthy ? 'ok' : 'failed',
      latency: rabbitMQLatency,
    };
    if (!isRabbitMQHealthy) allHealthy = false;
  } catch (error: any) {
    checks.rabbitmq = {
      status: 'failed',
      error: error.message,
    };
    allHealthy = false;
  }

  // Check Redis connection with timeout
  try {
    const redisCheckStart = Date.now();
    const { RedisService } = await import('../../src/services/idempotency.js');
    const isRedisHealthy = await Promise.race([
      RedisService.isHealthy(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), healthCheckTimeout)),
    ]);
    const redisLatency = Date.now() - redisCheckStart;
    checks.redis = {
      status: isRedisHealthy ? 'ok' : 'failed',
      latency: redisLatency,
    };
    if (!isRedisHealthy) allHealthy = false;
  } catch (error: any) {
    checks.redis = {
      status: 'failed',
      error: error.message,
    };
    allHealthy = false;
  }

  // Check Gemini API (lightweight check - just verify config exists)
  try {
    const geminiApiKey = config.gemini.apiKey;
    checks.gemini = {
      status: geminiApiKey && geminiApiKey.length > 0 ? 'ok' : 'failed',
    };
    if (!geminiApiKey || geminiApiKey.length === 0) allHealthy = false;
  } catch (error: any) {
    checks.gemini = {
      status: 'failed',
      error: error.message,
    };
    allHealthy = false;
  }

  checks.consumers = {
    status: activeConsumers.length > 0 ? 'ok' : 'failed',
  };
  if (activeConsumers.length === 0) allHealthy = false;

  // Check system resources
  try {
    const memUsage = process.memoryUsage();
    const memUsageMB = memUsage.heapUsed / 1024 / 1024;
    const memLimitMB = config.worker.maxProcessingTime > 0 ? 512 : 256; // Heuristic
    checks.memory = {
      status: memUsageMB < memLimitMB ? 'ok' : 'warning',
    };
    if (memUsageMB > memLimitMB * 1.5) allHealthy = false; // Critical threshold
  } catch (error: any) {
    checks.memory = {
      status: 'unknown',
      error: error.message,
    };
  }

  if (allHealthy) {
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      checks,
      activeConsumers: activeConsumers.length,
      uptime: process.uptime(),
    });
    return;
  }
  
  log.warning('Readiness check failed', { checks });
  res.status(503).json({
    status: 'not_ready',
    timestamp: new Date().toISOString(),
    checks,
    activeConsumers: activeConsumers.length,
  });
});

// Tracing endpoint for distributed tracing (if enabled)
app.get('/traces/:traceId?', async (req: Request, res: Response) => {
  if (!config.worker.enableTracing) {
    res.status(404).json({
      error: 'Tracing is not enabled',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    const { traceId } = req.params;
    if (traceId) {
      const summary = tracing.getTraceSummary(traceId);
      res.json({
        timestamp: new Date().toISOString(),
        ...summary,
      });
    } else {
      const spans = tracing.exportSpans();
      res.json({
        timestamp: new Date().toISOString(),
        spans,
        totalSpans: spans.length,
      });
    }
  } catch (error: any) {
    log.error('Failed to get traces', { error: error.message });
    res.status(500).json({
      error: 'Failed to retrieve traces',
      timestamp: new Date().toISOString(),
    });
  }
});

// Enhanced metrics endpoint with worker metrics
app.get('/metrics', async (_req: Request, res: Response) => {
  try {
    const rabbitMQMetrics = rabbitMQ.getComprehensiveMetrics();
    const queueMetrics = await rabbitMQ.getQueueMetrics();
    
    // Get Redis metrics
    const { RedisService } = await import('../../src/services/idempotency.js');
    const redisMetrics = RedisService.getMetrics();
    const redisConnectionInfo = await RedisService.getConnectionInfo().catch(() => null);

    // Check health status
    const [redisHealthy, rabbitMQHealthy] = await Promise.all([
      RedisService.isHealthy().catch(() => false),
      rabbitMQ.isConnectionHealthy().catch(() => false),
    ]);

    // Update system metrics
    metrics.updateSystemMetrics(
      {
        analyze: queueMetrics.analyze.depth,
        generate: queueMetrics.generate.depth,
      },
      activeConsumers.length
    );

    // Get worker metrics
    const workerMetrics = config.worker.enableMetrics ? metrics.getMetrics() : null;

    res.json({
      timestamp: new Date().toISOString(),
      service: 'meowacc-worker',
      version: process.env.npm_package_version || '1.0.0',
      rabbitmq: {
        ...rabbitMQMetrics,
        queues: queueMetrics,
        healthy: rabbitMQHealthy,
      },
      redis: {
        ...redisMetrics,
        connection: redisConnectionInfo,
        healthy: redisHealthy,
      },
      workers: {
        activeConsumers: activeConsumers.length,
        consumers: activeConsumers,
      },
      ...(workerMetrics && { worker: workerMetrics }),
    });
  } catch (error: any) {
    log.error('Failed to get metrics', { error: error.message });
    res.status(500).json({
      error: 'Failed to retrieve metrics',
      timestamp: new Date().toISOString(),
    });
  }
});

// Start HTTP server for health checks
const server = app.listen(config.port, () => {
  log.info('HTTP server started for health checks', { 
    port: config.port,
    nodeEnv: config.nodeEnv,
  });
});

// Start periodic health check updates with resource monitoring
function startHealthCheckUpdates(): void {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
  }

  healthCheckInterval = setInterval(async () => {
    if (isShuttingDown) {
      return;
    }

    try {
      const queueMetrics = await rabbitMQ.getQueueMetrics().catch(() => ({
        analyze: { depth: 0, consumers: 0 },
        generate: { depth: 0, consumers: 0 },
        archive: { depth: 0, consumers: 0 },
        dlq: { depth: 0, consumers: 0 },
      }));

      metrics.updateSystemMetrics(
        {
          analyze: queueMetrics.analyze.depth,
          generate: queueMetrics.generate.depth,
        },
        activeConsumers.length
      );

      // Memory monitoring and cleanup
      const memUsage = process.memoryUsage();
      const heapUsedMB = memUsage.heapUsed / 1024 / 1024;
      const heapTotalMB = memUsage.heapTotal / 1024 / 1024;
      const heapUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;

      // Log warning if memory usage is high
      if (heapUsagePercent > 80) {
        log.warning('High memory usage detected', {
          heapUsedMB: Math.round(heapUsedMB),
          heapTotalMB: Math.round(heapTotalMB),
          heapUsagePercent: Math.round(heapUsagePercent),
        });
      }

      // Clear old tracing spans if memory is high
      if (heapUsagePercent > 75 && config.worker.enableTracing) {
        tracing.clearOldSpans(1800000); // Clear spans older than 30 minutes
      }

      // Force garbage collection hint if available (Node.js with --expose-gc)
      if (global.gc && heapUsagePercent > 85) {
        try {
          global.gc();
          log.debug('Garbage collection triggered', {
            heapUsedMB: Math.round(heapUsedMB),
            heapTotalMB: Math.round(heapTotalMB),
          });
        } catch (gcError) {
          // GC not available or failed
        }
      }
    } catch (error: any) {
      log.warning('Health check update failed', { error: error.message });
    }
  }, config.worker.healthCheckInterval);
}

// Enhanced graceful shutdown handler with timeout and better cleanup
const gracefulShutdown = async (signal: string) => {
  log.info(`Received ${signal}, starting graceful shutdown`, {
    shutdownTimeout: `${config.worker.shutdownTimeout}ms`,
  });
  isShuttingDown = true;
  
  // Stop health check updates
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
  }
  
  // Stop accepting new HTTP requests
  const serverClosePromise = new Promise<void>((resolve) => {
    server.close(() => {
      log.info('HTTP server closed');
      resolve();
    });
    // Force close after 5 seconds
    setTimeout(() => {
      log.warning('HTTP server close timeout, forcing close');
      resolve();
    }, 5000);
  });
  
  // Set shutdown timeout
  const shutdownTimeout = setTimeout(() => {
    log.critical('Shutdown timeout exceeded, forcing exit', {
      timeout: `${config.worker.shutdownTimeout}ms`,
    });
    process.exit(1);
  }, config.worker.shutdownTimeout);
  
  try {
    // Wait for HTTP server to close
    await serverClosePromise;
    
    // Stop all consumers with timeout
    const stopConsumersPromise = Promise.race([
      rabbitMQ.stopAllConsumers(),
      new Promise<void>((_, reject) => 
        setTimeout(() => reject(new Error('Stop consumers timeout')), 10000)
      ),
    ]);
    
    try {
      await stopConsumersPromise;
      log.info('All consumers stopped', {
        activeConsumers: activeConsumers.length,
      });
    } catch (error: any) {
      log.warning('Error or timeout stopping consumers', { 
        error: error.message,
        activeConsumers: activeConsumers.length,
      });
    }
    
    // Wait for in-flight messages to complete (with timeout)
    const maxWaitForMessages = 5000; // 5 seconds
    const waitStartTime = Date.now();
    while (Date.now() - waitStartTime < maxWaitForMessages) {
      // Check if there are any active processing indicators
      // Note: This is a best-effort check - actual message processing
      // is handled by RabbitMQ service
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Close RabbitMQ connection with timeout
    const rabbitMQClosePromise = Promise.race([
      rabbitMQ.close(),
      new Promise<void>((_, reject) => 
        setTimeout(() => reject(new Error('RabbitMQ close timeout')), 5000)
      ),
    ]);
    
    try {
      await rabbitMQClosePromise;
      log.info('RabbitMQ connection closed');
    } catch (error: any) {
      log.warning('Error or timeout closing RabbitMQ connection', { 
        error: error.message,
      });
    }
    
    // Close Redis connection with timeout
    const redisClosePromise = Promise.race([
      (async () => {
        const { disconnectRedis } = await import('../../src/services/idempotency.js');
        await disconnectRedis();
      })(),
      new Promise<void>((_, reject) => 
        setTimeout(() => reject(new Error('Redis close timeout')), 5000)
      ),
    ]);
    
    try {
      await redisClosePromise;
      log.info('Redis connection closed');
    } catch (error: any) {
      log.warning('Error or timeout closing Redis connection', { 
        error: error.message,
      });
    }
    
  } catch (error: any) {
    log.error('Error during graceful shutdown', { 
      error: error.message,
      stack: config.monitoring.logLevel === 'DEBUG' ? error.stack : undefined,
    });
  } finally {
    clearTimeout(shutdownTimeout);
    log.info('Graceful shutdown completed', {
      duration: `${Date.now() - (Date.now() - config.worker.shutdownTimeout)}ms`,
    });
    process.exit(0);
  }
};

// Handle shutdown signals (Cloud Run sends SIGTERM)
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  log.critical('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
  log.critical('Unhandled promise rejection', { 
    reason: reason?.message || String(reason),
    promise: String(promise),
  });
  process.exit(1);
});

// Initialize alignment utilities with logger
setLogger(log);

// Pre-flight optimization: Start workers immediately (no delay)
// HTTP server starts first, then workers start in parallel
// This reduces cold start time for Cloud Run
(async () => {
  try {
    // Start workers immediately (pre-flight optimization)
    await startWorkers();
    startHealthCheckUpdates();
    log.info('Worker service fully initialized', {
      config: {
        port: config.port,
        nodeEnv: config.nodeEnv,
        logLevel: config.monitoring.logLevel,
        enableMetrics: config.worker.enableMetrics,
      },
      startupTime: `${process.uptime() * 1000}ms`,
    });
  } catch (error: any) {
    log.critical('Failed to start workers', { error: error.message });
    process.exit(1);
  }
})();

