/**
 * Alignment utilities to ensure worker follows backend Redis/RabbitMQ patterns
 * This module provides helpers to maintain consistency with the backend implementation
 */

import { jobStatus, JobInfo } from '../../src/services/jobStatus.js';
import { getJobMetadata, trackMessageState, getJobIdFromMessage } from '../../src/services/idempotency.js';
import { JobMessage } from '../../src/services/rabbitmq.js';
import * as amqp from 'amqplib';

/**
 * Extract message metadata from RabbitMQ message
 * Aligned with backend message metadata structure
 */
export function extractMessageMetadata(
  message: JobMessage,
  rawMessage: amqp.ConsumeMessage
): {
  messageId?: string;
  deliveryTag?: number;
  correlationId?: string;
  retryCount: number;
} {
  return {
    messageId: rawMessage.properties.messageId || 
               rawMessage.properties.headers?.['x-message-id'] as string | undefined,
    deliveryTag: rawMessage.fields.deliveryTag,
    correlationId: message.correlationId,
    retryCount: (rawMessage.properties.headers?.['x-retry-count'] || 0) as number,
  };
}

/**
 * Ensure job exists in Redis with proper metadata
 * Aligned with backend jobStatus.processWithLock behavior
 * This handles cases where RabbitMQ message exists but Redis entry was lost
 * Enhanced with retry logic and better error handling
 */
export async function ensureJobExists(
  jobId: string,
  message: JobMessage,
  metadata: ReturnType<typeof extractMessageMetadata>
): Promise<JobInfo> {
  let job = await jobStatus.get(jobId);
  
  if (!job) {
    // Job doesn't exist in Redis - create it as pending
    // This handles cases where RabbitMQ message exists but Redis entry was lost
    // Aligned with jobStatus.processWithLock behavior
    log.warning('Job not found in Redis, creating as pending', {
      jobId,
      correlationId: metadata.correlationId,
      messageId: metadata.messageId,
    });
    
    // Create job with metadata - with retry logic for transient failures
    let createAttempt = 0;
    const maxCreateAttempts = 3;
    while (createAttempt < maxCreateAttempts) {
      try {
        job = await jobStatus.create(
          jobId,
          message.type,
          metadata.correlationId,
          metadata.messageId,
          metadata.deliveryTag
        );
        
        // Verify job was created
        const verifyJob = await jobStatus.get(jobId);
        if (!verifyJob) {
          throw new Error('Job creation verification failed');
        }
        job = verifyJob;
        break;
      } catch (error: any) {
        createAttempt++;
        if (createAttempt >= maxCreateAttempts) {
          log.error('Failed to create job after retries', {
            jobId,
            correlationId: metadata.correlationId,
            messageId: metadata.messageId,
            attempts: createAttempt,
            error: error.message,
          });
          throw error;
        }
        // Exponential backoff with jitter
        const delay = Math.min(100 * Math.pow(2, createAttempt - 1) + Math.random() * 50, 500);
        log.warning('Retrying job creation', {
          jobId,
          attempt: createAttempt,
          delay: `${delay}ms`,
        });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    // Track message state if messageId exists (aligned with backend)
    if (metadata.messageId) {
      await trackMessageState(metadata.messageId, jobId).catch((error: any) => {
        log.warning('Failed to track message state', {
          jobId,
          messageId: metadata.messageId,
          error: error.message,
          note: 'Job created but message tracking failed',
        });
        // Don't throw - job creation succeeded
      });
    }
  } else {
    // Update metadata if missing (aligned with backend metadata tracking)
    const updates: Partial<JobInfo> = {};
    if (!job.messageId && metadata.messageId) {
      updates.messageId = metadata.messageId;
    }
    if (!job.deliveryTag && metadata.deliveryTag) {
      updates.deliveryTag = metadata.deliveryTag;
    }
    if (!job.correlationId && metadata.correlationId) {
      updates.correlationId = metadata.correlationId;
    }
    
    if (Object.keys(updates).length > 0) {
      // Retry metadata update for transient failures
      let updateAttempt = 0;
      const maxUpdateAttempts = 3;
      while (updateAttempt < maxUpdateAttempts) {
        try {
          const updateSuccess = await jobStatus.update(jobId, updates);
          if (updateSuccess) {
            job = await jobStatus.get(jobId) || job;
            break;
          } else {
            // Version conflict - get fresh job and retry
            job = await jobStatus.get(jobId) || job;
            updateAttempt++;
            if (updateAttempt < maxUpdateAttempts) {
              await new Promise(resolve => setTimeout(resolve, 50 * updateAttempt));
            }
          }
        } catch (error: any) {
          updateAttempt++;
          if (updateAttempt >= maxUpdateAttempts) {
            log.warning('Failed to update job metadata after retries', {
              jobId,
              attempts: updateAttempt,
              error: error.message,
              note: 'Job exists but metadata update failed',
            });
            // Don't throw - job exists, just metadata update failed
            break;
          }
          await new Promise(resolve => setTimeout(resolve, 50 * updateAttempt));
        }
      }
    }
  }
  
  // Ensure job exists (should always be defined at this point)
  if (!job) {
    throw new Error(`Job ${jobId} not found after ensureJobExists`);
  }
  
  return job;
}

/**
 * Verify Redis update completed before acknowledging message
 * Aligned with RabbitMQ service processMessage pattern
 * This ensures Redis and RabbitMQ are in sync
 * Enhanced with better error handling and retry logic
 */
export async function verifyRedisUpdate(
  jobId: string,
  expectedStatus: 'completed' | 'failed',
  maxWaitMs: number = 500
): Promise<boolean> {
  const startTime = Date.now();
  let lastError: Error | null = null;
  let attemptCount = 0;
  const maxAttempts = Math.ceil(maxWaitMs / 50); // One attempt every 50ms
  
  while (Date.now() - startTime < maxWaitMs && attemptCount < maxAttempts) {
    try {
      const job = await jobStatus.get(jobId);
      if (job && job.status === expectedStatus) {
        if (attemptCount > 0) {
          log.info('Redis update verified after retries', {
            jobId,
            expectedStatus,
            attempts: attemptCount,
            elapsed: `${Date.now() - startTime}ms`,
          });
        }
        return true;
      }
      
      attemptCount++;
      // Exponential backoff with jitter for retries
      const delay = Math.min(50 * Math.pow(1.2, attemptCount - 1) + Math.random() * 10, 100);
      await new Promise(resolve => setTimeout(resolve, delay));
    } catch (error: any) {
      lastError = error;
      attemptCount++;
      // On error, wait a bit longer before retrying
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  
  if (lastError) {
    log.warning('Redis update verification failed', {
      jobId,
      expectedStatus,
      attempts: attemptCount,
      elapsed: `${Date.now() - startTime}ms`,
      error: lastError.message,
    });
  } else {
    log.warning('Redis update verification timeout', {
      jobId,
      expectedStatus,
      attempts: attemptCount,
      elapsed: `${Date.now() - startTime}ms`,
      maxWaitMs,
    });
  }
  
  return false;
}

/**
 * Get job metadata from Redis
 * Aligned with backend getJobMetadata function
 */
export async function getJobMetadataFromRedis(jobId: string) {
  return getJobMetadata(jobId);
}

/**
 * Get jobId from messageId
 * Aligned with backend getJobIdFromMessage function
 */
export async function getJobIdFromMessageId(messageId: string) {
  return getJobIdFromMessage(messageId);
}

// Logger interface
interface Logger {
  warning: (message: string, meta?: Record<string, any>) => void;
  info: (message: string, meta?: Record<string, any>) => void;
  error: (message: string, meta?: Record<string, any>) => void;
}

// Logger instance (set by main worker)
let log: Logger = {
  warning: () => {},
  info: () => {},
  error: () => {},
};

export function setLogger(logger: Logger) {
  log = logger;
}

