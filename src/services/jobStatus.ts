import { RedisService, DistributedLock } from './idempotency.js';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface JobProgress {
  stage: 'queued' | 'preparing' | 'calling_api' | 'processing_response' | 'finalizing';
  progress: number; // 0-100
  message?: string; // Human-readable progress message
  estimatedTimeRemaining?: number; // Estimated seconds remaining
  lastUpdated: string; // ISO timestamp
}

export interface JobInfo {
  jobId: string;
  status: JobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  result?: any;
  error?: string;
  queuePosition?: number;
  type?: 'analyze' | 'generate';
  correlationId?: string; // Correlation ID for tracking across systems
  version?: number; // Optimistic locking version number
  messageId?: string; // RabbitMQ message ID for correlation
  deliveryTag?: number; // RabbitMQ delivery tag for tracking
  progress?: JobProgress; // Progress tracking for long-running operations
  retryCount?: number; // Number of retry attempts
  apiCallDuration?: number; // Duration of API call in milliseconds
  totalDuration?: number; // Total job duration in milliseconds
}

// TTL for job status (24 hours)
const JOB_TTL = 86400; // 24 hours in seconds

/**
 * Save job to Redis with TTL (internal helper)
 */
async function saveJob(job: JobInfo): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    // Fallback: log warning in production
    console.warn('Redis not available, job status not persisted:', job.jobId);
    return;
  }

  try {
    const key = RedisService.getKey(`job:${job.jobId}`);
    const data = JSON.stringify(job);
    
    await RedisService.executeWithCircuitBreaker(
      () => redis.setex(key, JOB_TTL, data),
      'setex'
    );
  } catch (error) {
    console.error('Error saving job status:', error);
    // Graceful degradation - continue without persistence
  }
}

/**
 * Production-ready job status service using Redis
 * Supports distributed systems with automatic expiration
 */
export const jobStatus = {
  /**
   * Create a new job status entry
   */
  async create(
    jobId: string, 
    type?: 'analyze' | 'generate', 
    correlationId?: string,
    messageId?: string,
    deliveryTag?: number
  ): Promise<JobInfo> {
    const job: JobInfo = {
      jobId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      type,
      correlationId,
      version: 1, // Start with version 1 for optimistic locking
      messageId,
      deliveryTag,
    };
    
    await saveJob(job);
    return job;
  },

  /**
   * Get job status by ID
   */
  async get(jobId: string): Promise<JobInfo | undefined> {
    const redis = RedisService.getInstance();
    if (!redis) {
      // Fallback to in-memory if Redis not available (development only)
      return undefined;
    }

    try {
      const key = RedisService.getKey(`job:${jobId}`);
      const data = await RedisService.executeWithCircuitBreaker(
        () => redis.get(key),
        'get'
      );
      
      if (!data) {
        return undefined;
      }
      
      return JSON.parse(data) as JobInfo;
    } catch (error) {
      console.error('Error getting job status:', error);
      return undefined;
    }
  },

  /**
   * Update job with partial updates
   * Uses optimistic locking with version numbers to prevent conflicts
   */
  async update(jobId: string, updates: Partial<JobInfo>, expectedVersion?: number): Promise<boolean> {
    const job = await this.get(jobId);
    if (job) {
      // Optimistic locking: check version if provided
      if (expectedVersion !== undefined && job.version !== undefined) {
        if (job.version !== expectedVersion) {
          console.warn(`Job ${jobId} version mismatch: expected ${expectedVersion}, got ${job.version}`);
          return false; // Conflict detected
        }
      }
      
      // Increment version for optimistic locking
      const newVersion = (job.version || 1) + 1;
      Object.assign(job, updates, { version: newVersion });
      await saveJob(job);
      return true;
    }
    return false;
  },

  /**
   * Set job status with optional result/error
   */
  async setStatus(
    jobId: string,
    status: JobStatus,
    result?: any,
    error?: string
  ): Promise<void> {
    const job = await this.get(jobId) || {
      jobId,
      status: 'pending' as JobStatus,
      createdAt: new Date().toISOString(),
    };

    const now = new Date().toISOString();
    job.status = status;
    if (status === 'processing') {
      job.startedAt = job.startedAt || now;
    } else if (status === 'completed' || status === 'failed') {
      job.completedAt = now;
      // Calculate total duration if startedAt exists
      if (job.startedAt) {
        job.totalDuration = new Date(now).getTime() - new Date(job.startedAt).getTime();
      }
    }
    if (result !== undefined) job.result = result;
    if (error !== undefined) job.error = error;
    
    await saveJob(job);
  },

  /**
   * Update job progress for long-running operations
   */
  async updateProgress(
    jobId: string,
    progress: Partial<JobProgress>
  ): Promise<boolean> {
    const job = await this.get(jobId);
    if (!job) {
      return false;
    }

    const currentProgress: JobProgress = job.progress || {
      stage: 'queued',
      progress: 0,
      lastUpdated: new Date().toISOString(),
    };

    const updatedProgress: JobProgress = {
      ...currentProgress,
      ...progress,
      lastUpdated: new Date().toISOString(),
    };

    job.progress = updatedProgress;
    await saveJob(job);
    return true;
  },

  /**
   * Increment retry count
   */
  async incrementRetryCount(jobId: string): Promise<number> {
    const job = await this.get(jobId);
    if (!job) {
      return 0;
    }

    job.retryCount = (job.retryCount || 0) + 1;
    await saveJob(job);
    return job.retryCount;
  },

  /**
   * Record API call duration
   */
  async recordApiCallDuration(jobId: string, duration: number): Promise<void> {
    const job = await this.get(jobId);
    if (job) {
      job.apiCallDuration = duration;
      await saveJob(job);
    }
  },

  /**
   * Cancel a pending job
   */
  async cancel(jobId: string): Promise<boolean> {
    const job = await this.get(jobId);
    if (job && job.status === 'pending') {
      job.status = 'cancelled';
      await saveJob(job);
      return true;
    }
    return false;
  },

  /**
   * Get jobs by correlation ID (for tracking related jobs)
   */
  async getByCorrelationId(correlationId: string): Promise<JobInfo[]> {
    const redis = RedisService.getInstance();
    if (!redis) {
      return [];
    }

    try {
      // Search for jobs with this correlation ID
      // Note: This is a simple implementation that scans job keys
      // For better performance with many jobs, consider using Redis Search or
      // maintaining a separate index: correlationId -> jobIds
      const pattern = RedisService.getKey('job:*');
      const keys: string[] = [];
      let cursor = '0';

      do {
        const result = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = result[0];
        keys.push(...result[1]);
      } while (cursor !== '0');

      // Get all jobs and filter by correlationId
      const jobs: JobInfo[] = [];
      if (keys.length > 0) {
        const pipeline = redis.pipeline();
        keys.forEach(key => pipeline.get(key));
        const results = await pipeline.exec();

        results?.forEach(([err, data]) => {
          if (!err && data) {
            try {
              const job = JSON.parse(data as string) as JobInfo;
              if (job.correlationId === correlationId) {
                jobs.push(job);
              }
            } catch (parseError) {
              // Ignore parse errors
            }
          }
        });
      }

      return jobs.sort((a, b) => 
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    } catch (error) {
      console.error('Error getting jobs by correlation ID:', error);
      return [];
    }
  },

  /**
   * Get multiple jobs by IDs (batch operation)
   */
  async getMany(jobIds: string[]): Promise<Map<string, JobInfo>> {
    const redis = RedisService.getInstance();
    if (!redis || jobIds.length === 0) {
      return new Map();
    }

    try {
      const keys = jobIds.map(id => RedisService.getKey(`job:${id}`));
      const results = await RedisService.pipeline(
        keys.map(key => ['get', key] as [string, ...any[]])
      ) as (string | null)[];

      const jobs = new Map<string, JobInfo>();
      results.forEach((data: string | null) => {
        if (data) {
          try {
            const job = JSON.parse(data) as JobInfo;
            jobs.set(job.jobId, job);
          } catch (error) {
            console.error('Error parsing job data:', error);
          }
        }
      });

      return jobs;
    } catch (error) {
      console.error('Error getting multiple jobs:', error);
      return new Map();
    }
  },

  /**
   * Cleanup is handled automatically by Redis TTL
   * This method is kept for compatibility but does nothing
   */
  cleanup(): void {
    // Redis TTL handles cleanup automatically
    // No manual cleanup needed
  },

  /**
   * Process job with distributed lock to prevent duplicate processing
   * This is the recommended way for workers to process jobs
   * Enhanced to ensure Redis updates complete before returning
   */
  async processWithLock<T>(
    jobId: string,
    processor: (job: JobInfo) => Promise<T>
  ): Promise<T> {
    return DistributedLock.withLock(
      `job:process:${jobId}`,
      async () => {
        const job = await this.get(jobId);
        if (!job) {
          // If job doesn't exist in Redis, create it as pending
          // This handles cases where RabbitMQ message exists but Redis entry was lost
          console.warn(`Job ${jobId} not found in Redis, creating as pending`);
          // Try to extract message metadata if available
          await this.create(jobId);
          const newJob = await this.get(jobId);
          if (!newJob) {
            throw new Error(`Failed to create job ${jobId}`);
          }
          return this.processWithLock(jobId, processor); // Retry with new job
        }

        // Check if already processing or completed
        if (job.status === 'processing') {
          throw new Error(`Job ${jobId} is already being processed`);
        }
        if (job.status === 'completed') {
          // Allow idempotent processing - return existing result if available
          return processor(job);
        }
        if (job.status === 'failed' || job.status === 'cancelled') {
          throw new Error(`Job ${jobId} is in ${job.status} state`);
        }

        // Update to processing - ensure this completes before proceeding
        // Use optimistic locking to prevent conflicts
        const currentVersion = job.version || 1;
        const updateSuccess = await this.update(jobId, { status: 'processing', startedAt: new Date().toISOString() }, currentVersion);
        if (!updateSuccess) {
          // Version conflict - retry by getting fresh job state
          const freshJob = await this.get(jobId);
          if (freshJob && freshJob.status === 'processing') {
            // Already processing, might be another worker - check if we should proceed
            console.warn(`Job ${jobId} already in processing state, may be duplicate`);
          } else {
            throw new Error(`Failed to update job ${jobId} to processing status (version conflict)`);
          }
        }
        
        // Verify the update was successful
        const updatedJob = await this.get(jobId);
        if (!updatedJob || updatedJob.status !== 'processing') {
          throw new Error(`Failed to update job ${jobId} to processing status`);
        }

        try {
          // Process job
          const result = await processor(job);
          
          // Ensure result is stored before returning
          // The processor should call setStatus, but we verify here
          const finalJob = await this.get(jobId);
          if (finalJob && finalJob.status === 'processing') {
            // If still processing, the processor didn't update status
            // This shouldn't happen if processor follows the pattern, but safety check
            console.warn(`Job ${jobId} still in processing state after processor completed`);
          }
          
          return result;
        } catch (error: any) {
          // Update to failed on error - ensure this completes
          // Use optimistic locking to prevent conflicts
          try {
            const currentJob = await this.get(jobId);
            if (currentJob) {
              const currentVersion = currentJob.version || 1;
              const updateSuccess = await this.update(
                jobId, 
                { 
                  status: 'failed', 
                  completedAt: new Date().toISOString(),
                  error: error.message 
                }, 
                currentVersion
              );
              if (!updateSuccess) {
                // Version conflict - try once more without version check
                await this.setStatus(jobId, 'failed', undefined, error.message);
              }
            } else {
              await this.setStatus(jobId, 'failed', undefined, error.message);
            }
            
            // Verify update
            const failedJob = await this.get(jobId);
            if (failedJob && failedJob.status !== 'failed') {
              console.error(`Failed to update job ${jobId} to failed status`);
            }
          } catch (statusError) {
            console.error(`Error updating job ${jobId} to failed:`, statusError);
            // Don't throw - the original error is more important
          }
          throw error;
        }
      },
      { lockTTL: 300000, timeout: 5000 } // 5 minute lock, 5 second timeout
    );
  },
};

