/**
 * Worker Example - Using processWithLock() for Reliable Job Processing
 * 
 * This example demonstrates how to create a worker that processes jobs
 * from RabbitMQ using the improved workflow with distributed locking.
 * 
 * Features:
 * - Distributed locking to prevent duplicate processing
 * - Automatic status management
 * - Error handling with automatic status updates
 * - Direct Redis updates (no HTTP calls needed)
 */

import { rabbitMQ, JobMessage } from '../src/services/rabbitmq.js';
import { jobStatus } from '../src/services/jobStatus.js';
import { isDuplicate, markProcessed } from '../src/services/idempotency.js';
import { createGeminiClient, GeminiClient } from '../src/services/geminiClient.js';
import * as amqp from 'amqplib';

// Initialize Gemini client
const geminiClient = createGeminiClient();

/**
 * Example: Process image analysis job with Gemini API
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
 * Example: Process image generation job with Gemini API
 */
async function processGenerateJob(
  message: JobMessage,
  gemini: GeminiClient,
  jobId: string
): Promise<any> {
  const { payload } = message;
  
  if (!payload.image || !payload.prompt) {
    throw new Error('Image and prompt are required for generation');
  }

  // Update progress: preparing
  await jobStatus.updateProgress(jobId, {
    stage: 'preparing',
    progress: 10,
    message: 'Preparing image for generation',
  });

  const apiStartTime = Date.now();

  // Call Gemini API with progress tracking
  const generatedImage = await gemini.generateImage(
    payload.image,
    payload.prompt,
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
      console.log(`[${jobId}] Processing job with correlationId: ${correlationId}`);
    }

    // Optional: Check for duplicate using idempotency key
    // This is an additional safety check
    if (idempotencyKey) {
      const duplicate = await isDuplicate(idempotencyKey);
      if (duplicate) {
        console.log(`[${jobId}] Duplicate detected, skipping`, { correlationId });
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
      console.log(`[${jobId}] Lock acquired, processing job...`, { correlationId });

      // Check if job is already completed (idempotent processing)
      if (job.status === 'completed') {
        console.log(`[${jobId}] Job already completed, skipping`);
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

      console.log(`[${jobId}] Job completed successfully`, { correlationId });
    });

    // Acknowledge message only after successful processing
    // Note: The RabbitMQ service will handle acknowledgment automatically
    // if you're using the consume() method, but you can also acknowledge manually
    // if needed for custom logic

  } catch (error: any) {
    console.error(`[${jobId}] Job processing failed:`, error.message, { correlationId });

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

    // Error handling:
    // - If lock acquisition fails, the error will be thrown
    // - If processing fails, status is automatically set to 'failed'
    // - You can decide whether to requeue or send to DLQ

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
      console.log(`[${jobId}] Retryable error, will requeue (${messageRetryCount + 1}/${maxRetries}, job retry: ${retryCount})`);
      // Don't acknowledge - let RabbitMQ handle requeue
      throw error; // Throw to trigger RabbitMQ retry logic
    } else {
      console.error(`[${jobId}] Non-retryable error or max retries exceeded, sending to DLQ`, {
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
 * Start worker for analyze queue
 */
export async function startAnalyzeWorker(): Promise<void> {
  console.log('Starting analyze worker...');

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

  console.log(`✅ Analyze worker started with consumer tag: ${consumerTag}`);
}

/**
 * Start worker for generate queue
 */
export async function startGenerateWorker(): Promise<void> {
  console.log('Starting generate worker...');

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

  console.log(`✅ Generate worker started with consumer tag: ${consumerTag}`);
}

/**
 * Start all workers
 */
export async function startWorkers(): Promise<void> {
  try {
    // Start both workers
    await Promise.all([
      startAnalyzeWorker(),
      startGenerateWorker(),
    ]);

    console.log('✅ All workers started successfully');

    // Keep process alive
    process.on('SIGTERM', async () => {
      console.log('Received SIGTERM, shutting down workers...');
      await rabbitMQ.close();
      process.exit(0);
    });

    process.on('SIGINT', async () => {
      console.log('Received SIGINT, shutting down workers...');
      await rabbitMQ.close();
      process.exit(0);
    });

  } catch (error: any) {
    console.error('Failed to start workers:', error);
    process.exit(1);
  }
}

// Run workers if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  startWorkers().catch(console.error);
}

