import { RedisService } from './idempotency.js';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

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
  async create(jobId: string, type?: 'analyze' | 'generate'): Promise<JobInfo> {
    const job: JobInfo = {
      jobId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      type,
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
   */
  async update(jobId: string, updates: Partial<JobInfo>): Promise<void> {
    const job = await this.get(jobId);
    if (job) {
      Object.assign(job, updates);
      await saveJob(job);
    }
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

    job.status = status;
    if (status === 'processing') {
      job.startedAt = new Date().toISOString();
    } else if (status === 'completed' || status === 'failed') {
      job.completedAt = new Date().toISOString();
    }
    if (result !== undefined) job.result = result;
    if (error !== undefined) job.error = error;
    
    await saveJob(job);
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
};

