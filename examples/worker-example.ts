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
import * as amqp from 'amqplib';

/**
 * Example: Process image analysis job
 */
async function processAnalyzeJob(message: JobMessage): Promise<any> {
  const { jobId, payload } = message;
  
  console.log(`[${jobId}] Processing analyze job...`);
  
  // Your actual processing logic here
  // For example, call AI API, process image, etc.
  const result = {
    analysis: 'example analysis result',
    confidence: 0.95,
    processedAt: new Date().toISOString(),
  };
  
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  return result;
}

/**
 * Example: Process image generation job
 */
async function processGenerateJob(message: JobMessage): Promise<any> {
  const { jobId, payload } = message;
  
  console.log(`[${jobId}] Processing generate job...`);
  
  // Your actual processing logic here
  // For example, call AI API, generate image, etc.
  const result = {
    imageUrl: 'https://example.com/generated-image.png',
    generatedAt: new Date().toISOString(),
  };
  
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 2000));
  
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

      // Process based on job type
      let result: any;
      if (type === 'analyze') {
        result = await processAnalyzeJob(message);
      } else if (type === 'generate') {
        result = await processGenerateJob(message);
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

    // Error handling:
    // - If lock acquisition fails, the error will be thrown
    // - If processing fails, status is automatically set to 'failed'
    // - You can decide whether to requeue or send to DLQ

    // Determine if error is retryable
    const isRetryable = isRetryableError(error);
    const retryCount = (rawMessage.properties.headers?.['x-retry-count'] || 0) as number;
    const maxRetries = 3;

    if (isRetryable && retryCount < maxRetries) {
      console.log(`[${jobId}] Retryable error, will requeue (${retryCount + 1}/${maxRetries})`);
      // Don't acknowledge - let RabbitMQ handle requeue
      throw error; // Throw to trigger RabbitMQ retry logic
    } else {
      console.error(`[${jobId}] Non-retryable error or max retries exceeded, sending to DLQ`);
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

