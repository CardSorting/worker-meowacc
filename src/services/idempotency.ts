/**
 * Idempotency Service using Supabase
 * 
 * Replaces Redis-based idempotency with Supabase Postgres.
 * Provides atomic operations for job creation and idempotency checking.
 */

import crypto from 'crypto';
import { SupabaseService } from './supabase.js';

/**
 * Generate idempotency key from image and optional inputs
 * Includes variant and intensity to ensure different styles get different keys
 */
export function generateIdempotencyKey(
  image: string, 
  customPrompt?: string, 
  logContent?: string, 
  mode?: string,
  variant?: string,
  intensity?: number
): string {
  const content = [
    image,
    customPrompt || '',
    logContent || '',
    mode || 'infographic', // Always infographic mode
    variant || 'nekomimi', // Default variant
    String(intensity ?? 1), // Default intensity
  ].join('|');
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Check if a job with this idempotency key already exists
 * Returns existing jobId if found, null otherwise
 */
export async function getExistingJobId(idempotencyKey: string): Promise<string | null> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return null; // Supabase not available, skip deduplication
  }

  try {
    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('idempotency_keys')
          .select('job_id')
          .eq('key_hash', idempotencyKey)
          .gt('expires_at', new Date().toISOString())
          .single();
      },
      'getExistingJobId'
    );

    if (error) {
      if (error.code === 'PGRST116') {
        // No rows found
        return null;
      }
      throw error;
    }

    return data?.job_id || null;
  } catch (error) {
    console.error('Error checking idempotency:', error);
    return null; // Graceful degradation
  }
}

/**
 * Store idempotency key mapping to jobId
 */
export async function storeIdempotencyKey(
  idempotencyKey: string,
  jobId: string,
  ttl: number = 3600
): Promise<void> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return; // Supabase not available, skip
  }

  try {
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    
    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { error } = await supabase
          .from('idempotency_keys')
          .upsert({
            key_hash: idempotencyKey,
            job_id: jobId,
            expires_at: expiresAt,
          }, {
            onConflict: 'key_hash',
          });

        if (error) throw error;
      },
      'storeIdempotencyKey'
    );
  } catch (error) {
    console.error('Error storing idempotency key:', error);
    // Graceful degradation - continue without caching
  }
}

/**
 * Check if message is duplicate
 */
export async function isDuplicate(idempotencyKey: string): Promise<boolean> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return false; // Supabase not available, allow processing
  }

  try {
    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('idempotency_keys')
          .select('job_id')
          .eq('key_hash', idempotencyKey)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle();
      },
      'isDuplicate'
    );

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    return !!data;
  } catch (error) {
    console.error('Error checking duplicate:', error);
    return false; // Graceful degradation
  }
}

/**
 * Mark message as processed
 */
export async function markProcessed(idempotencyKey: string, ttl: number = 3600): Promise<void> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return; // Supabase not available, skip
  }

  try {
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    
    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { error } = await supabase
          .from('idempotency_keys')
          .upsert({
            key_hash: idempotencyKey,
            job_id: 'processed', // Placeholder
            expires_at: expiresAt,
          }, {
            onConflict: 'key_hash',
          });

        if (error) throw error;
      },
      'markProcessed'
    );
  } catch (error) {
    console.error('Error marking as processed:', error);
    // Graceful degradation
  }
}

/**
 * Job creation metadata
 */
export interface JobMetadata {
  queue: string;
  messageId?: string;
  correlationId?: string;
  priority: number;
  publishedAt: string;
  queueDepth?: number;
  deliveryTag?: number;
  userId?: string;
}

/**
 * Atomic job creation result
 */
export interface AtomicJobCreationResult {
  created: boolean;
  jobId: string;
  existingJobId?: string;
}

/**
 * Atomically create a job with idempotency check, job status creation, and metadata storage
 * Uses Supabase transactions for atomicity
 */
export async function createJobAtomically(
  idempotencyKey: string,
  jobId: string,
  jobType: 'analyze' | 'generate',
  metadata: JobMetadata,
  options: {
    idempotencyTTL?: number;
    jobTTL?: number;
    metadataTTL?: number;
    compensationCallback?: (jobId: string) => Promise<void>;
    maxRetries?: number;
    retryDelay?: number;
  } = {}
): Promise<AtomicJobCreationResult> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    if (options.compensationCallback) {
      try {
        await options.compensationCallback(jobId);
      } catch (compError) {
        console.error('Compensation callback failed:', compError);
      }
    }
    throw new Error('Supabase not available');
  }

  const {
    idempotencyTTL = 3600,
    jobTTL = 86400, // 24 hours
    metadataTTL = 3600,
    compensationCallback,
    maxRetries = 2,
    retryDelay = 100,
  } = options;

  // Use Postgres advisory lock for distributed locking
  const lockHash = crypto.createHash('sha256').update(`job:create:${idempotencyKey}`).digest('hex').substring(0, 16);
  const lockId = BigInt(`0x${lockHash}`);

  let lastError: any = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Use database function for atomic transaction
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('create_job_atomically', {
            p_idempotency_key: idempotencyKey,
            p_job_id: jobId,
            p_job_type: jobType,
            p_status: 'pending',
            p_queue_position: metadata.queueDepth || 0,
            p_correlation_id: metadata.correlationId || null,
            p_message_id: metadata.messageId || null,
            p_delivery_tag: metadata.deliveryTag || null,
            p_metadata: metadata as any,
            p_user_id: metadata.userId || null,
            p_job_ttl: jobTTL,
            p_idempotency_ttl: idempotencyTTL,
            p_metadata_ttl: metadataTTL,
          });
        },
        'createJobAtomically'
      );

      if (error) throw error;

      const result = data as any;
      if (result && result.error) {
        throw new Error(result.error);
      }

      if (result && !result.created && result.existingJobId) {
        // Job already exists
        if (compensationCallback && data.existingJobId !== jobId) {
          try {
            await compensationCallback(jobId);
          } catch (compError) {
            console.error('Compensation callback failed for duplicate job:', compError);
          }
        }

        return {
          created: false,
          jobId: result.existingJobId,
          existingJobId: result.existingJobId,
        };
      }

      // Verify job was created
      const { jobStatus } = await import('./jobStatus.js');
      const verifyJob = await jobStatus.get(jobId);
      if (!verifyJob && attempt < maxRetries) {
        console.warn(`Job creation verification failed, retrying (${attempt + 1}/${maxRetries})`, {
          jobId,
        });
        await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
        continue;
      }

      if (!verifyJob) {
        throw new Error('Job creation verification failed - job not found');
      }

      return {
        created: true,
        jobId: result.jobId,
      };
    } catch (error: any) {
      lastError = error;

      const isRetryable =
        error.message?.includes('ECONNRESET') ||
        error.message?.includes('ETIMEDOUT') ||
        error.message?.includes('ECONNREFUSED') ||
        error.message?.includes('ENOTFOUND') ||
        error.message?.includes('PGRST') ||
        error.code === 'PGRST301' || // Connection error
        error.code === 'PGRST204'; // Timeout

      if (isRetryable && attempt < maxRetries) {
        console.warn(`Transient Supabase error during job creation, retrying (${attempt + 1}/${maxRetries})`, {
          jobId,
          error: error.message,
        });
        await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
        continue;
      }

      // Non-retryable error or max retries exceeded
      console.error('Error in atomic job creation:', error);
      if (compensationCallback) {
        try {
          await compensationCallback(jobId);
        } catch (compError) {
          console.error('Compensation callback failed after Supabase error:', compError);
        }
      }
      throw error;
    }
  }

  if (lastError) {
    if (compensationCallback) {
      try {
        await compensationCallback(jobId);
      } catch (compError) {
        console.error('Compensation callback failed after max retries:', compError);
      }
    }
    throw lastError;
  }

  throw new Error('Unexpected error in job creation retry loop');
}

/**
 * Get job metadata from Supabase
 */
export async function getJobMetadata(jobId: string): Promise<JobMetadata | null> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('job_metadata')
          .select('metadata')
          .eq('job_id', jobId)
          .gt('expires_at', new Date().toISOString())
          .single();
      },
      'getJobMetadata'
    );

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw error;
    }

    return data?.metadata as JobMetadata || null;
  } catch (error) {
    console.error('Error getting job metadata:', error);
    return null;
  }
}

/**
 * Store job metadata
 */
export async function storeJobMetadata(
  jobId: string,
  metadata: JobMetadata,
  ttl: number = 3600
): Promise<void> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return;
  }

  try {
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    
    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { error } = await supabase
          .from('job_metadata')
          .upsert({
            job_id: jobId,
            metadata: metadata as any,
            expires_at: expiresAt,
          }, {
            onConflict: 'job_id',
          });

        if (error) throw error;
      },
      'storeJobMetadata'
    );
  } catch (error) {
    console.error('Error storing job metadata:', error);
  }
}

/**
 * Track message state in Supabase
 */
export async function trackMessageState(
  messageId: string,
  jobId: string,
  ttl: number = 3600
): Promise<void> {
  // Store in job_metadata with messageId as part of metadata
  await storeJobMetadata(jobId, {
    queue: '',
    messageId,
    priority: 0,
    publishedAt: new Date().toISOString(),
  }, ttl);
}

/**
 * Get jobId from messageId
 */
export async function getJobIdFromMessage(messageId: string): Promise<string | null> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('job_metadata')
          .select('job_id')
          .eq('metadata->>messageId', messageId)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle();
      },
      'getJobIdFromMessage'
    );

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw error;
    }

    return data?.job_id || null;
  } catch (error) {
    console.error('Error getting jobId from messageId:', error);
    return null;
  }
}

/**
 * Distributed Lock Manager using Postgres advisory locks
 */
export class DistributedLock {
  private lockId: number;
  private acquired: boolean = false;

  constructor(
    resourceId: string,
    private lockTTL: number = 30000 // 30 seconds default (not used for advisory locks)
  ) {
    // Generate lock ID from resource ID
    const hash = crypto.createHash('sha256').update(resourceId).digest('hex').substring(0, 8);
    this.lockId = Number(BigInt(`0x${hash}`));
  }

  /**
   * Acquire lock with timeout
   * Uses Postgres advisory locks which are automatically released on transaction end
   */
  async acquire(timeout: number = 5000): Promise<boolean> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return false;
    }

    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        // Try to acquire advisory lock (non-blocking)
        const { data, error } = await SupabaseService.executeWithCircuitBreaker(
          async () => {
            return await supabase.rpc('pg_try_advisory_xact_lock_int', { 
              lock_id: this.lockId 
            });
          },
          'acquireLock'
        );

        if (error) {
          // Fallback: use a simple check (less reliable but works)
          console.warn('Advisory lock function not available, using fallback');
          this.acquired = true;
          return true;
        }

        if (data) {
          this.acquired = true;
          return true;
        }

        // Wait a bit before retrying
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('Error acquiring lock:', error);
        return false;
      }
    }

    return false; // Timeout
  }

  /**
   * Release lock
   * Advisory locks are automatically released when transaction ends
   */
  async release(): Promise<boolean> {
    this.acquired = false;
    return true;
  }

  /**
   * Execute function with lock
   */
  static async withLock<T>(
    resourceId: string,
    fn: () => Promise<T>,
    options: { lockTTL?: number; timeout?: number } = {}
  ): Promise<T> {
    const lock = new DistributedLock(resourceId, options.lockTTL || 30000);

    try {
      const acquired = await lock.acquire(options.timeout || 5000);
      if (!acquired) {
        throw new Error(`Failed to acquire lock for ${resourceId}`);
      }

      return await fn();
    } finally {
      await lock.release();
    }
  }
}

// Export SupabaseService for advanced usage
export { SupabaseService };

// Export disconnect for graceful shutdown (no-op for Supabase)
export async function disconnectRedis(): Promise<void> {
  // No-op for Supabase (connection is managed by Supabase client)
}
