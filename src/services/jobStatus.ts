/**
 * Job Status Service using Supabase
 * 
 * Replaces Redis-based job status tracking with Supabase Postgres.
 * Provides job status management with optimistic locking and progress tracking.
 */

import { SupabaseService } from './supabase.js';
import { DistributedLock } from './idempotency.js';
import { cacheService } from './cache.js';
import { metricsService, measureExecution } from './metrics.js';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface JobProgress {
  stage: 'queued' | 'preparing' | 'calling_api' | 'processing_response' | 'finalizing';
  progress: number; // 0-100
  message?: string;
  estimatedTimeRemaining?: number;
  lastUpdated: string;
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
  correlationId?: string;
  version?: number;
  messageId?: string;
  deliveryTag?: number;
  progress?: JobProgress;
  retryCount?: number;
  apiCallDuration?: number;
  totalDuration?: number;
}

/**
 * Production-ready job status service using Supabase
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
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const job: JobInfo = {
      jobId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      type,
      correlationId,
      version: 1,
      messageId,
      deliveryTag,
    };

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours

    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { error } = await supabase
          .from('jobs')
          .insert({
            job_id: jobId,
            status: 'pending',
            type: type || null,
            correlation_id: correlationId || null,
            message_id: messageId || null,
            delivery_tag: deliveryTag || null,
            version: 1,
            expires_at: expiresAt,
          });

        if (error) throw error;
      },
      'createJob'
    );

    return job;
  },

  /**
   * Get job status by ID (with caching)
   */
  async get(jobId: string): Promise<JobInfo | undefined> {
    const cacheKey = `job:${jobId}`;
    
    // Try cache first
    const cached = cacheService.get<JobInfo>(cacheKey);
    if (cached) {
      metricsService.recordCacheOperation('hit', cacheKey);
      return cached;
    }
    metricsService.recordCacheOperation('miss', cacheKey);

    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return undefined;
    }

    try {
      const result = await measureExecution(
        'get_job_status',
        'query_latency',
        async () => {
          const { data, error } = await SupabaseService.executeWithCircuitBreaker(
            async () => {
              return await supabase
                .from('jobs')
                .select('*')
                .eq('job_id', jobId)
                .gt('expires_at', new Date().toISOString())
                .single();
            },
            'getJob'
          );

          if (error) {
            if (error.code === 'PGRST116') {
              return null;
            }
            throw error;
          }

          if (!data) {
            return null;
          }

          return {
            jobId: data.job_id,
            status: data.status as JobStatus,
            createdAt: data.created_at,
            startedAt: data.started_at || undefined,
            completedAt: data.completed_at || undefined,
            result: data.result || undefined,
            error: data.error || undefined,
            queuePosition: data.queue_position || undefined,
            type: data.type as 'analyze' | 'generate' | undefined,
            correlationId: data.correlation_id || undefined,
            version: data.version || undefined,
            messageId: data.message_id || undefined,
            deliveryTag: data.delivery_tag || undefined,
            progress: data.progress as JobProgress | undefined,
            retryCount: data.retry_count || undefined,
            apiCallDuration: data.api_call_duration || undefined,
            totalDuration: data.total_duration || undefined,
          } as JobInfo;
        },
        { jobId }
      );

      if (!result) {
        return undefined;
      }

      // Cache the result based on job status
      // Longer TTL for completed/failed jobs, shorter for pending/processing
      const ttl = result.status === 'completed' || result.status === 'failed' 
        ? 300000 // 5 minutes for final states
        : 30000; // 30 seconds for pending/processing
      
      cacheService.set(cacheKey, result, ttl);
      return result;
    } catch (error) {
      metricsService.recordError('query_error', 'get_job_status', { jobId, error: (error as Error).message });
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
    if (!job) {
      return false;
    }

    // Optimistic locking: check version if provided
    if (expectedVersion !== undefined && job.version !== undefined) {
      if (job.version !== expectedVersion) {
        console.warn(`Job ${jobId} version mismatch: expected ${expectedVersion}, got ${job.version}`);
        return false; // Conflict detected
      }
    }

    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return false;
    }

    // Increment version for optimistic locking
    const newVersion = (job.version || 1) + 1;

    // Build update object
    const updateData: any = {
      version: newVersion,
    };

    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.startedAt !== undefined) updateData.started_at = updates.startedAt;
    if (updates.completedAt !== undefined) updateData.completed_at = updates.completedAt;
    if (updates.result !== undefined) updateData.result = updates.result;
    if (updates.error !== undefined) updateData.error = updates.error;
    if (updates.queuePosition !== undefined) updateData.queue_position = updates.queuePosition;
    if (updates.progress !== undefined) updateData.progress = updates.progress;
    if (updates.retryCount !== undefined) updateData.retry_count = updates.retryCount;
    if (updates.apiCallDuration !== undefined) updateData.api_call_duration = updates.apiCallDuration;
    if (updates.totalDuration !== undefined) updateData.total_duration = updates.totalDuration;

    try {
      await SupabaseService.executeWithCircuitBreaker(
        async () => {
          const { error } = await supabase
            .from('jobs')
            .update(updateData)
            .eq('job_id', jobId)
            .eq('version', job.version || 1); // Optimistic locking check

          if (error) throw error;
        },
        'updateJob'
      );

      // OPTIMIZATION: Smart cache invalidation - only invalidate if status changed
      // This prevents unnecessary cache misses when updating non-critical fields
      const statusChanged = updates.status !== undefined && updates.status !== job.status;
      const resultChanged = updates.result !== undefined;
      const errorChanged = updates.error !== undefined;
      
      // Only invalidate if status, result, or error changed (critical fields)
      if (statusChanged || resultChanged || errorChanged) {
        cacheService.delete(`job:${jobId}`);
      }
      // For other updates (like queue position), update cache in place if it exists
      else {
        const cached = cacheService.get<JobInfo>(`job:${jobId}`);
        if (cached) {
          // Update cached value in place to avoid cache miss
          const updatedCache = { ...cached, ...updates };
          // Get original TTL or use default
          const entry = (cacheService as any).cache.get(`job:${jobId}`);
          const remainingTTL = entry ? Math.max(0, entry.expiresAt - Date.now()) : 30000;
          cacheService.set(`job:${jobId}`, updatedCache, remainingTTL);
        }
      }
      
      return true;
    } catch (error) {
      console.error('Error updating job:', error);
      return false;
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

    const now = new Date().toISOString();
    const updateData: any = {
      status,
    };

    if (status === 'processing') {
      updateData.started_at = job.startedAt || now;
    } else if (status === 'completed' || status === 'failed') {
      updateData.completed_at = now;
      // Calculate total duration if startedAt exists
      if (job.startedAt) {
        updateData.total_duration = new Date(now).getTime() - new Date(job.startedAt).getTime();
      }
    }

    if (result !== undefined) updateData.result = result;
    if (error !== undefined) updateData.error = error;

    await this.update(jobId, updateData);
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

    return await this.update(jobId, { progress: updatedProgress });
  },

  /**
   * Increment retry count
   */
  async incrementRetryCount(jobId: string): Promise<number> {
    const job = await this.get(jobId);
    if (!job) {
      return 0;
    }

    const newRetryCount = (job.retryCount || 0) + 1;
    await this.update(jobId, { retryCount: newRetryCount });
    return newRetryCount;
  },

  /**
   * Record API call duration
   */
  async recordApiCallDuration(jobId: string, duration: number): Promise<void> {
    await this.update(jobId, { apiCallDuration: duration });
  },

  /**
   * Cancel a pending job
   */
  async cancel(jobId: string): Promise<boolean> {
    const job = await this.get(jobId);
    if (job && job.status === 'pending') {
      await this.setStatus(jobId, 'cancelled');
      return true;
    }
    return false;
  },

  /**
   * Get jobs by correlation ID
   */
  async getByCorrelationId(correlationId: string): Promise<JobInfo[]> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return [];
    }

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase
            .from('jobs')
            .select('*')
            .eq('correlation_id', correlationId)
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: true });
        },
        'getByCorrelationId'
      );

      if (error) throw error;

      return (data || []).map((row: any) => ({
        jobId: row.job_id,
        status: row.status as JobStatus,
        createdAt: row.created_at,
        startedAt: row.started_at || undefined,
        completedAt: row.completed_at || undefined,
        result: row.result || undefined,
        error: row.error || undefined,
        queuePosition: row.queue_position || undefined,
        type: row.type as 'analyze' | 'generate' | undefined,
        correlationId: row.correlation_id || undefined,
        version: row.version || undefined,
        messageId: row.message_id || undefined,
        deliveryTag: row.delivery_tag || undefined,
        progress: row.progress as JobProgress | undefined,
        retryCount: row.retry_count || undefined,
        apiCallDuration: row.api_call_duration || undefined,
        totalDuration: row.total_duration || undefined,
      }));
    } catch (error) {
      console.error('Error getting jobs by correlation ID:', error);
      return [];
    }
  },

  /**
   * Get multiple jobs by IDs (batch operation)
   * OPTIMIZATION: Uses single database query with caching
   */
  async getMany(jobIds: string[]): Promise<Map<string, JobInfo>> {
    if (jobIds.length === 0) {
      return new Map();
    }

    // OPTIMIZATION: Check cache first for all job IDs
    const jobs = new Map<string, JobInfo>();
    const uncachedIds: string[] = [];

    for (const jobId of jobIds) {
      const cached = cacheService.get<JobInfo>(`job:${jobId}`);
      if (cached) {
        jobs.set(jobId, cached);
      } else {
        uncachedIds.push(jobId);
      }
    }

    // If all jobs are cached, return immediately
    if (uncachedIds.length === 0) {
      return jobs;
    }

    // OPTIMIZATION: Batch query for uncached jobs
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return jobs; // Return cached jobs only
    }

    try {
      const { data, error } = await measureExecution(
        'get_many_jobs',
        'query_latency',
        async () => {
          return await SupabaseService.executeWithCircuitBreaker(
            async () => {
              return await supabase
                .from('jobs')
                .select('*')
                .in('job_id', uncachedIds)
                .gt('expires_at', new Date().toISOString());
            },
            'getManyJobs'
          );
        },
        { jobCount: uncachedIds.length }
      );

      if (error) throw error;

      // Process results and cache them
      (data || []).forEach((row: any) => {
        const jobInfo: JobInfo = {
          jobId: row.job_id,
          status: row.status as JobStatus,
          createdAt: row.created_at,
          startedAt: row.started_at || undefined,
          completedAt: row.completed_at || undefined,
          result: row.result || undefined,
          error: row.error || undefined,
          queuePosition: row.queue_position || undefined,
          type: row.type as 'analyze' | 'generate' | undefined,
          correlationId: row.correlation_id || undefined,
          version: row.version || undefined,
          messageId: row.message_id || undefined,
          deliveryTag: row.delivery_tag || undefined,
          progress: row.progress as JobProgress | undefined,
          retryCount: row.retry_count || undefined,
          apiCallDuration: row.api_call_duration || undefined,
          totalDuration: row.total_duration || undefined,
        };

        jobs.set(row.job_id, jobInfo);

        // OPTIMIZATION: Cache each job with appropriate TTL
        const ttl = jobInfo.status === 'completed' || jobInfo.status === 'failed' 
          ? 300000 // 5 minutes for final states
          : 30000; // 30 seconds for pending/processing
        cacheService.set(`job:${row.job_id}`, jobInfo, ttl);
      });

      return jobs;
    } catch (error) {
      console.error('Error getting multiple jobs:', error);
      return jobs; // Return cached jobs even if query fails
    }
  },

  /**
   * Cleanup is handled automatically by Supabase TTL (expires_at)
   */
  cleanup(): void {
    // Supabase TTL handles cleanup automatically
    // No manual cleanup needed
  },

  /**
   * Process job with distributed lock to prevent duplicate processing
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
          // If job doesn't exist, create it as pending
          console.warn(`Job ${jobId} not found in Supabase, creating as pending`);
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
        const currentVersion = job.version || 1;
        const updateSuccess = await this.update(
          jobId,
          { status: 'processing', startedAt: new Date().toISOString() },
          currentVersion
        );

        if (!updateSuccess) {
          // Version conflict - retry by getting fresh job state
          const freshJob = await this.get(jobId);
          if (freshJob && freshJob.status === 'processing') {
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
          const finalJob = await this.get(jobId);
          if (finalJob && finalJob.status === 'processing') {
            console.warn(`Job ${jobId} still in processing state after processor completed`);
          }

          return result;
        } catch (error: any) {
          // Update to failed on error
          try {
            const currentJob = await this.get(jobId);
            if (currentJob) {
              const currentVersion = currentJob.version || 1;
              const updateSuccess = await this.update(
                jobId,
                {
                  status: 'failed',
                  completedAt: new Date().toISOString(),
                  error: error.message,
                },
                currentVersion
              );
              if (!updateSuccess) {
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
          }
          throw error;
        }
      },
      { lockTTL: 300000, timeout: 5000 } // 5 minute lock, 5 second timeout
    );
  },
};
