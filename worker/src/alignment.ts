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
    
    // Create job with metadata
    job = await jobStatus.create(
      jobId,
      message.type,
      metadata.correlationId,
      metadata.messageId,
      metadata.deliveryTag
    );
    
    // Track message state if messageId exists (aligned with backend)
    if (metadata.messageId) {
      await trackMessageState(metadata.messageId, jobId).catch(() => {
        // Ignore tracking errors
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
      await jobStatus.update(jobId, updates);
      job = await jobStatus.get(jobId) || job;
    }
  }
  
  return job;
}

/**
 * Verify Redis update completed before acknowledging message
 * Aligned with RabbitMQ service processMessage pattern
 * This ensures Redis and RabbitMQ are in sync
 */
export async function verifyRedisUpdate(
  jobId: string,
  expectedStatus: 'completed' | 'failed',
  maxWaitMs: number = 500
): Promise<boolean> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < maxWaitMs) {
    try {
      const job = await jobStatus.get(jobId);
      if (job && job.status === expectedStatus) {
        return true;
      }
      
      // Wait a bit before retrying
      await new Promise(resolve => setTimeout(resolve, 50));
    } catch (error) {
      // Ignore errors, will retry
    }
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

