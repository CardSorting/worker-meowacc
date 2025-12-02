/**
 * Cloud Run Worker Service for Processing AI Jobs
 * 
 * This worker service processes jobs from RabbitMQ queues using distributed locking
 * for reliable job processing. It's designed to run on Cloud Run with:
 * - Health check endpoints for Cloud Run
 * - Graceful shutdown handling
 * - Structured logging
 * - Automatic reconnection and error recovery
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

// Initialize Gemini client
const geminiClient = createGeminiClient();

// Express app for health checks (Cloud Run requirement)
const app = express();
const PORT = process.env.PORT || 8080;

// Service health state
let isShuttingDown = false;
let isReady = false;
let activeConsumers: string[] = [];

// Structured logging utility
interface LogEntry {
  severity: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: string;
  timestamp: string;
  [key: string]: any;
}

const log = {
  debug: (message: string, meta?: Record<string, any>) => {
    writeLog('DEBUG', message, meta);
  },
  info: (message: string, meta?: Record<string, any>) => {
    writeLog('INFO', message, meta);
  },
  warning: (message: string, meta?: Record<string, any>) => {
    writeLog('WARNING', message, meta);
  },
  error: (message: string, meta?: Record<string, any>) => {
    writeLog('ERROR', message, meta);
  },
  critical: (message: string, meta?: Record<string, any>) => {
    writeLog('CRITICAL', message, meta);
  },
};

function writeLog(severity: LogEntry['severity'], message: string, meta?: Record<string, any>) {
  const entry: LogEntry = {
    severity,
    message,
    timestamp: new Date().toISOString(),
    ...(meta && meta),
  };
  
  // Cloud Run expects structured JSON logs
  console.log(JSON.stringify(entry));
}

/**
 * Process image analysis job with Gemini API
 */
async function processAnalyzeJob(
  message: JobMessage,
  gemini: GeminiClient,
  jobId: string
): Promise<any> {
  const { payload } = message;
  
  if (!payload.image) {
    throw new Error('Image is required for analysis');
  }

  // Update progress: preparing
  await jobStatus.updateProgress(jobId, {
    stage: 'preparing',
    progress: 10,
    message: 'Preparing image for analysis',
  });

  const apiStartTime = Date.now();

  // Call Gemini API with progress tracking
  const analysis = await gemini.analyzeImage(
    payload.image,
    payload.prompt || 'Analyze this image and provide a detailed description suitable for image transformation.',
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

  const apiCallDuration = Date.now() - apiStartTime;
  await jobStatus.recordApiCallDuration(jobId, apiCallDuration);

  // Update progress: completed
  await jobStatus.updateProgress(jobId, {
    stage: 'finalizing',
    progress: 100,
    message: 'Analysis completed',
  });

  const result = {
    analysis,
    confidence: 0.95,
    processedAt: new Date().toISOString(),
    apiCallDuration,
  };
  
  return result;
}

/**
 * Process image generation job with Gemini API
 */
async function processGenerateJob(
  message: JobMessage,
  gemini: GeminiClient,
  jobId: string
): Promise<any> {
  const { payload } = message;
  
  // Validate new payload structure
  const generatePayload = payload as GenerateJobPayload;
  if (!generatePayload.image) {
    throw new Error('Image is required for generation');
  }
  
  // Extract raw inputs
  const {
    image,
    customPrompt,
    logContent,
    mode = 'standard',
    variant,
    intensity,
    mangaPanelConfig,
  } = generatePayload;
  
  // Perform layout analysis if needed (for infographic mode)
  let layoutAnalysis;
  if (mode === 'infographic' && logContent) {
    layoutAnalysis = analyzeLayout(logContent, customPrompt);
  }
  
  // Enhance prompt server-side
  const enhancedPrompt = enhancePrompt({
    customPrompt,
    logContent,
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

  // Call Gemini API with enhanced prompt
  const generatedImage = await gemini.generateImage(
    image,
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

  const apiCallDuration = Date.now() - apiStartTime;
  await jobStatus.recordApiCallDuration(jobId, apiCallDuration);

  // Update progress: completed
  await jobStatus.updateProgress(jobId, {
    stage: 'finalizing',
    progress: 100,
    message: 'Image generation completed',
  });

  const result = {
    image: generatedImage,
    generatedAt: new Date().toISOString(),
    apiCallDuration,
  };
  
  return result;
}

/**
 * Check if error is retryable
 */
function isRetryableError(error: any): boolean {
  // Retry on rate limits, timeouts, network errors
  if (error.status === 429 || error.status === 503 || error.status === 502) {
    return true;
  }

  // Retry on network errors
  if (
    error.code === 'ETIMEDOUT' ||
    error.code === 'ECONNRESET' ||
    error.code === 'ECONNREFUSED' ||
    error.code === 'ENOTFOUND'
  ) {
    return true;
  }

  // Don't retry on validation errors, authentication errors, etc.
  if (error.status === 400 || error.status === 401 || error.status === 403) {
    return false;
  }

  // Default: retry on unknown errors (could be transient)
  return true;
}

/**
 * Message handler using processWithLock()
 * This is the recommended way to process jobs
 */
async function handleJobMessage(
  message: JobMessage,
  rawMessage: amqp.ConsumeMessage
): Promise<void> {
  const { jobId, idempotencyKey, correlationId, type, payload } = message;

  try {
    // Log correlation ID for tracking
    if (correlationId) {
      log.info(`Processing job with correlationId`, { jobId, correlationId });
    }

    // Optional: Check for duplicate using idempotency key
    // This is an additional safety check
    if (idempotencyKey) {
      const duplicate = await isDuplicate(idempotencyKey);
      if (duplicate) {
        log.info('Duplicate detected, skipping', { jobId, correlationId });
        // Message already processed, acknowledge
        return;
      }
    }

    // Process job with distributed lock
    // This automatically:
    // 1. Acquires distributed lock
    // 2. Sets job status to 'processing'
    // 3. Processes the job
    // 4. Releases lock on completion or error
    await jobStatus.processWithLock(jobId, async (job) => {
      log.info('Lock acquired, processing job', { jobId, correlationId });

      // Check if job is already completed (idempotent processing)
      if (job.status === 'completed') {
        log.info('Job already completed, skipping', { jobId });
        return;
      }

      // Update progress: queued -> processing
      await jobStatus.updateProgress(jobId, {
        stage: 'queued',
        progress: 5,
        message: 'Job queued and ready to process',
      });

      // Process based on job type
      let result: any;
      if (type === 'analyze') {
        result = await processAnalyzeJob(message, geminiClient, jobId);
      } else if (type === 'generate') {
        result = await processGenerateJob(message, geminiClient, jobId);
      } else {
        throw new Error(`Unknown job type: ${type}`);
      }

      // Update job status to completed
      await jobStatus.setStatus(jobId, 'completed', result);

      // Mark as processed for idempotency
      if (idempotencyKey) {
        await markProcessed(idempotencyKey);
      }

      log.info('Job completed successfully', { jobId, correlationId });
    });

  } catch (error: any) {
    log.error('Job processing failed', { 
      jobId, 
      error: error.message,
      correlationId,
    });

    // Update progress to show error
    await jobStatus.updateProgress(jobId, {
      stage: 'finalizing',
      progress: 0,
      message: `Error: ${error.message}`,
    }).catch(() => {
      // Ignore progress update errors
    });

    // Increment retry count
    const retryCount = await jobStatus.incrementRetryCount(jobId);

    // Determine if error is retryable
    const isRetryable = isRetryableError(error);
    const messageRetryCount = (rawMessage.properties.headers?.['x-retry-count'] || 0) as number;
    const maxRetries = 3;

    // Check if error is from Gemini API and has retryable flag
    const geminiRetryable = error.retryable !== false && (
      error.code === 'RATE_LIMIT_EXCEEDED' ||
      error.code === 'ETIMEDOUT' ||
      error.status >= 500
    );

    if ((isRetryable || geminiRetryable) && messageRetryCount < maxRetries && retryCount <= maxRetries) {
      log.info('Retryable error, will requeue', { 
        jobId,
        messageRetryCount: messageRetryCount + 1,
        maxRetries,
        jobRetryCount: retryCount,
      });
      // Don't acknowledge - let RabbitMQ handle requeue
      throw error; // Throw to trigger RabbitMQ retry logic
    } else {
      log.error('Non-retryable error or max retries exceeded, sending to DLQ', {
        jobId,
        messageRetryCount,
        jobRetryCount: retryCount,
        errorCode: error.code,
        errorStatus: error.status,
      });
      // Don't acknowledge - will go to DLQ
      throw error;
    }
  }
}

/**
 * Start worker for analyze queue
 */
async function startAnalyzeWorker(): Promise<void> {
  log.info('Starting analyze worker');

  // Connect to RabbitMQ
  await rabbitMQ.connect();

  // Start consuming with optimized configuration
  const consumerTag = await rabbitMQ.consume(
    'ai.analyze',
    handleJobMessage,
    {
      prefetch: 2,        // Process 2 messages concurrently
      concurrency: 2,     // Match prefetch
      maxRetries: 3,      // Retry up to 3 times
      retryDelay: 1000,   // 1 second initial delay
      retryBackoff: 2,    // Exponential backoff
      autoAck: false,     // Manual acknowledgment (recommended)
    }
  );

  activeConsumers.push(consumerTag);
  log.info('Analyze worker started', { consumerTag });
}

/**
 * Start worker for generate queue
 */
async function startGenerateWorker(): Promise<void> {
  log.info('Starting generate worker');

  // Connect to RabbitMQ
  await rabbitMQ.connect();

  // Start consuming with optimized configuration
  const consumerTag = await rabbitMQ.consume(
    'ai.generate',
    handleJobMessage,
    {
      prefetch: 1,        // Process 1 message at a time (generation is slower)
      concurrency: 1,     // Match prefetch
      maxRetries: 3,      // Retry up to 3 times
      retryDelay: 2000,   // 2 second initial delay
      retryBackoff: 2,    // Exponential backoff
      autoAck: false,     // Manual acknowledgment (recommended)
    }
  );

  activeConsumers.push(consumerTag);
  log.info('Generate worker started', { consumerTag });
}

/**
 * Start all workers
 */
async function startWorkers(): Promise<void> {
  try {
    // Start both workers
    await Promise.all([
      startAnalyzeWorker(),
      startGenerateWorker(),
    ]);

    isReady = true;
    log.info('All workers started successfully', { 
      activeConsumers: activeConsumers.length,
    });
  } catch (error: any) {
    log.critical('Failed to start workers', { error: error.message });
    process.exit(1);
  }
}

// Health check endpoints (required for Cloud Run)
app.get('/health', (_req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    service: 'meowacc-worker',
  });
});

// Readiness probe - indicates the service is ready to accept traffic
app.get('/ready', async (_req: Request, res: Response) => {
  if (isShuttingDown) {
    log.warning('Service is shutting down');
    return res.status(503).json({
      status: 'shutting_down',
      timestamp: new Date().toISOString(),
    });
  }
  
  if (!isReady) {
    log.warning('Service is not ready');
    return res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
    });
  }
  
  // Check all dependencies
  const checks: Record<string, string> = {};
  let allHealthy = true;

  // Check RabbitMQ connection
  try {
    const isRabbitMQHealthy = await rabbitMQ.isConnectionHealthy();
    checks.rabbitmq = isRabbitMQHealthy ? 'ok' : 'failed';
    if (!isRabbitMQHealthy) allHealthy = false;
  } catch (error: any) {
    checks.rabbitmq = 'failed';
    allHealthy = false;
  }

  // Check Redis connection
  try {
    const { RedisService } = await import('../../src/services/idempotency.js');
    const isRedisHealthy = await RedisService.isHealthy();
    checks.redis = isRedisHealthy ? 'ok' : 'failed';
    if (!isRedisHealthy) allHealthy = false;
  } catch (error: any) {
    checks.redis = 'failed';
    allHealthy = false;
  }

  checks.consumers = activeConsumers.length > 0 ? 'ok' : 'failed';
  if (activeConsumers.length === 0) allHealthy = false;

  if (allHealthy) {
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      checks,
      activeConsumers: activeConsumers.length,
    });
    return;
  }
  
  log.warning('Readiness check failed', { checks });
  return res.status(503).json({
    status: 'not_ready',
    timestamp: new Date().toISOString(),
    checks,
  });
});

// Metrics endpoint for monitoring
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

    res.json({
      timestamp: new Date().toISOString(),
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
const server = app.listen(PORT, () => {
  log.info('HTTP server started for health checks', { port: PORT });
});

// Graceful shutdown handler
const gracefulShutdown = async (signal: string) => {
  log.info(`Received ${signal}, starting graceful shutdown`);
  isShuttingDown = true;
  
  // Stop accepting new HTTP requests
  server.close(() => {
    log.info('HTTP server closed');
  });
  
  // Stop all consumers
  try {
    await rabbitMQ.stopAllConsumers();
    log.info('All consumers stopped');
  } catch (error: any) {
    log.warning('Error stopping consumers', { error: error.message });
  }
  
  // Close RabbitMQ connection
  try {
    await rabbitMQ.close();
    log.info('RabbitMQ connection closed');
  } catch (error: any) {
    log.warning('Error closing RabbitMQ connection', { error: error.message });
  }
  
  // Close Redis connection
  try {
    const { disconnectRedis } = await import('../../src/services/idempotency.js');
    await disconnectRedis();
    log.info('Redis connection closed');
  } catch (error: any) {
    log.warning('Error closing Redis connection', { error: error.message });
  }
  
  log.info('Graceful shutdown completed');
  process.exit(0);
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

// Start workers after a short delay to allow HTTP server to start
setTimeout(() => {
  startWorkers().catch((error) => {
    log.critical('Failed to start workers', { error: error.message });
    process.exit(1);
  });
}, 1000);

