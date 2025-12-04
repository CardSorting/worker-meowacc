/**
 * Supabase Queue Service
 * 
 * Postgres-based queue using Supabase (replaces RabbitMQ).
 * Uses SELECT FOR UPDATE SKIP LOCKED for concurrent job processing.
 * 
 * Jobs are automatically processed by Supabase Edge Functions when inserted.
 * The consume() method is optional for custom workers, but Edge Functions
 * handle processing automatically via database webhooks/triggers.
 */

import { SupabaseService } from './supabase.js';
import { v4 as uuidv4 } from 'uuid';

export interface QueueMessage {
  jobId: string;
  queue: string;
  payload: any;
  priority?: number;
  idempotencyKey?: string;
  correlationId?: string;
  maxRetries?: number;
}

export interface QueueMetrics {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  total: number;
}

/**
 * Supabase Queue Service
 * Provides queue functionality using Postgres
 */
class SupabaseQueueService {
  private workerId: string;
  private isShuttingDown: boolean = false;
  private activeConsumers: Map<string, {
    queue: string;
    handler: (message: QueueMessage) => Promise<void>;
    intervalId: NodeJS.Timeout | null;
    isProcessing: boolean;
  }> = new Map();

  constructor() {
    // Generate unique worker ID
    this.workerId = `worker-${uuidv4().substring(0, 8)}`;
  }

  /**
   * Publish a job to the queue
   */
  async publish(
    queue: string,
    payload: any,
    options: {
      priority?: number;
      idempotencyKey?: string;
      correlationId?: string;
      maxRetries?: number;
      jobId?: string;
      userId?: string;
    } = {}
  ): Promise<string> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const jobId = options.jobId || uuidv4();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours

    const { error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('job_queue')
          .insert({
            job_id: jobId,
            queue_name: queue,
            payload: payload as any,
            priority: Math.max(0, Math.min(10, options.priority || 5)),
            idempotency_key: options.idempotencyKey || null,
            correlation_id: options.correlationId || null,
            max_retries: options.maxRetries || 3,
            user_id: options.userId || null,
            expires_at: expiresAt,
          });
      },
      'publishJob'
    );

    if (error) {
      // Handle duplicate key error (idempotency)
      if (error.code === '23505') { // Unique violation
        // Job already exists, return existing job ID
        const { data: existing } = await supabase
          .from('job_queue')
          .select('job_id')
          .eq('queue_name', queue)
          .eq('idempotency_key', options.idempotencyKey)
          .single();

        if (existing) {
          return existing.job_id;
        }
      }
      throw error;
    }

    return jobId;
  }

  /**
   * Get queue depth (number of pending jobs)
   */
  async getQueueDepth(queue: string): Promise<number> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return 0;
    }

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('get_queue_depth', { p_queue_name: queue });
        },
        'getQueueDepth'
      );

      if (error) throw error;
      return data || 0;
    } catch (error) {
      console.error(`Error getting queue depth for ${queue}:`, error);
      return 0;
    }
  }

  /**
   * OPTIMIZATION: Get queue depth and processing count in parallel
   * This reduces database round trips by executing queries in parallel
   * Note: This is different from getQueueMetrics() which returns QueueMetrics
   */
  async getQueueDepthAndProcessingCount(queue: string, jobType?: 'analyze' | 'generate'): Promise<{
    queueDepth: number;
    processingCount: number;
  }> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return { queueDepth: 0, processingCount: 0 };
    }

    try {
      // Execute both queries in parallel for better performance
      const [queueDepthResult, processingCountResult] = await Promise.all([
        // Get queue depth
        SupabaseService.executeWithCircuitBreaker(
          async () => {
            const { data, error } = await supabase.rpc('get_queue_depth', { p_queue_name: queue });
            if (error) throw error;
            return data || 0;
          },
          'getQueueDepth'
        ).catch(() => 0),
        // Get processing count (only if jobType provided)
        jobType
          ? SupabaseService.executeWithCircuitBreaker(
              async () => {
                const { count, error } = await supabase
                  .from('jobs')
                  .select('job_id', { count: 'exact', head: true })
                  .eq('status', 'processing')
                  .eq('type', jobType)
                  .gt('expires_at', new Date().toISOString());
                
                if (error) throw error;
                return count || 0;
              },
              'getProcessingCount'
            ).catch(() => 0)
          : Promise.resolve(0),
      ]);

      return {
        queueDepth: queueDepthResult || 0,
        processingCount: processingCountResult || 0,
      };
    } catch (error) {
      console.error(`Error getting queue metrics for ${queue}:`, error);
      return { queueDepth: 0, processingCount: 0 };
    }
  }

  /**
   * Dequeue a job from the queue
   * Uses SELECT FOR UPDATE SKIP LOCKED for concurrent processing
   */
  async dequeue(queue: string, workerId?: string): Promise<QueueMessage | null> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return null;
    }

    const worker = workerId || this.workerId;
    const lockTimeout = 300; // 5 minutes

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('dequeue_job', {
            p_queue_name: queue,
            p_worker_id: worker,
            p_lock_timeout_seconds: lockTimeout,
          });
        },
        'dequeueJob'
      );

      if (error) throw error;

      if (!data || data.length === 0) {
        return null;
      }

      const job = data[0];
      return {
        jobId: job.job_id,
        queue: job.queue_name,
        payload: job.payload,
        priority: job.priority,
        idempotencyKey: job.idempotency_key,
        correlationId: job.correlation_id,
        maxRetries: job.max_retries,
      };
    } catch (error) {
      console.error(`Error dequeuing from ${queue}:`, error);
      return null;
    }
  }

  /**
   * Mark job as completed
   */
  async complete(jobId: string, result?: any): Promise<void> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return;
    }

    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { error } = await supabase.rpc('complete_job', {
          p_job_id: jobId,
          p_result: result || null,
        });

        if (error) throw error;
      },
      'completeJob'
    );
  }

  /**
   * Mark job as failed with dead letter queue support
   */
  async fail(
    jobId: string, 
    errorMessage: string, 
    shouldRetry: boolean = false,
    errorStack?: string,
    metadata?: Record<string, any>
  ): Promise<{ movedToDLQ: boolean; retryCount?: number }> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    try {
      // Try enhanced fail_job_with_dlq first, fallback to original if not available
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('fail_job_with_dlq', {
            p_job_id: jobId,
            p_error_message: errorMessage,
            p_error_stack: errorStack || null,
            p_should_retry: shouldRetry,
            p_metadata: metadata || null,
          });
        },
        'failJobWithDLQ'
      );

      if (error) {
        // Fallback to original fail_job if enhanced version doesn't exist
        if (error.code === '42883') { // Function does not exist
          await SupabaseService.executeWithCircuitBreaker(
            async () => {
              const { error: fallbackError } = await supabase.rpc('fail_job', {
                p_job_id: jobId,
                p_error_message: errorMessage,
                p_should_retry: shouldRetry,
              });
              if (fallbackError) throw fallbackError;
            },
            'failJob'
          );
          return { movedToDLQ: false };
        }
        throw error;
      }

      const result = data as any;
      return {
        movedToDLQ: result.moved_to_dlq === true,
        retryCount: result.retry_count,
      };
    } catch (error: any) {
      console.error('Error failing job:', error);
      throw error;
    }
  }

  /**
   * Consume messages from a queue (polling-based)
   * 
   * NOTE: This method is deprecated. Jobs are automatically processed by
   * Supabase Edge Functions via database webhooks. This method is kept
   * for backward compatibility or custom processing needs.
   * 
   * For automatic processing, set up database webhooks in Supabase Dashboard.
   */
  async consume(
    queue: string,
    handler: (message: QueueMessage) => Promise<void>,
    options: {
      pollInterval?: number; // Milliseconds between polls (default: 1000)
      concurrency?: number; // Number of concurrent messages to process (default: 1)
    } = {}
  ): Promise<string> {
    const {
      pollInterval = 1000,
      concurrency = 1,
    } = options;

    const consumerId = `consumer-${uuidv4()}`;
    let processingCount = 0;

    const processQueue = async () => {
      if (this.isShuttingDown || processingCount >= concurrency) {
        return;
      }

      try {
        const message = await this.dequeue(queue);
        if (!message) {
          return; // No jobs available
        }

        processingCount++;
        const consumer = this.activeConsumers.get(consumerId);
        if (consumer) {
          consumer.isProcessing = true;
        }

        // Process message
        try {
          await handler(message);
          await this.complete(message.jobId);
        } catch (error: any) {
          console.error(`Error processing job ${message.jobId}:`, error);
          
          // Determine if should retry
          const shouldRetry = this.isRetryableError(error);
          const errorStack = error.stack || undefined;
          await this.fail(
            message.jobId, 
            error.message || String(error), 
            shouldRetry,
            errorStack,
            { queue: queue, handlerError: true }
          );
        } finally {
          processingCount--;
          if (consumer) {
            consumer.isProcessing = false;
          }
        }
      } catch (error) {
        console.error(`Error in queue consumer for ${queue}:`, error);
      }
    };

    // Start polling
    const intervalId = setInterval(processQueue, pollInterval);

    this.activeConsumers.set(consumerId, {
      queue,
      handler,
      intervalId,
      isProcessing: false,
    });

    // Process immediately
    processQueue();

    return consumerId;
  }

  /**
   * Stop consuming from a queue
   */
  async stopConsumer(consumerId: string): Promise<void> {
    const consumer = this.activeConsumers.get(consumerId);
    if (!consumer) {
      return;
    }

    if (consumer.intervalId) {
      clearInterval(consumer.intervalId);
    }

    this.activeConsumers.delete(consumerId);
  }

  /**
   * Stop all consumers
   */
  async stopAllConsumers(): Promise<void> {
    const consumerIds = Array.from(this.activeConsumers.keys());
    await Promise.all(consumerIds.map(id => this.stopConsumer(id)));
  }

  /**
   * Get queue metrics
   */
  async getQueueMetrics(queue: string): Promise<QueueMetrics> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
        total: 0,
      };
    }

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase
            .from('job_queue')
            .select('status')
            .eq('queue_name', queue)
            .gt('expires_at', new Date().toISOString());
        },
        'getQueueMetrics'
      );

      if (error) throw error;

      const metrics: QueueMetrics = {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
        total: data?.length || 0,
      };

      (data || []).forEach((row: any) => {
        const status = row.status;
        if (status === 'pending') metrics.pending++;
        else if (status === 'processing') metrics.processing++;
        else if (status === 'completed') metrics.completed++;
        else if (status === 'failed') metrics.failed++;
      });

      return metrics;
    } catch (error) {
      console.error(`Error getting queue metrics for ${queue}:`, error);
      return {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
        total: 0,
      };
    }
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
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
   * Get dead letter queue items
   */
  async getDLQItems(
    queue?: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<Array<{
    id: string;
    jobId: string;
    queueName: string;
    errorMessage: string;
    retryCount: number;
    maxRetries: number;
    failedAt: string;
    status: 'failed' | 'retrying' | 'recovered';
    metadata?: any;
  }>> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return [];
    }

    try {
      let query = supabase
        .from('dead_letter_queue')
        .select('*')
        .order('failed_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (queue) {
        query = query.eq('queue_name', queue);
      }

      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => query,
        'getDLQItems'
      );

      if (error) throw error;

      return (data || []).map((item: any) => ({
        id: item.id,
        jobId: item.job_id,
        queueName: item.queue_name,
        errorMessage: item.error_message,
        retryCount: item.retry_count,
        maxRetries: item.max_retries,
        failedAt: item.failed_at,
        status: item.status,
        metadata: item.metadata || {},
      }));
    } catch (error) {
      console.error('Error getting DLQ items:', error);
      return [];
    }
  }

  /**
   * Reprocess a dead letter queue item
   */
  async reprocessDLQItem(
    dlqId: string,
    newQueue?: string
  ): Promise<{ newJobId: string; queueName: string }> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase not available');
    }

    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase.rpc('reprocess_dlq_item', {
          p_dlq_id: dlqId,
          p_new_queue_name: newQueue || null,
        });
      },
      'reprocessDLQItem'
    );

    if (error) {
      throw new Error(`Failed to reprocess DLQ item: ${error.message}`);
    }

    const result = data as any;
    if (result.error) {
      throw new Error(result.error);
    }

    return {
      newJobId: result.new_job_id,
      queueName: result.queue_name,
    };
  }

  /**
   * Get dead letter queue statistics
   */
  async getDLQStats(queue?: string, hoursBack: number = 24): Promise<{
    totalFailed: number;
    totalRecovered: number;
    totalRetrying: number;
    oldestFailure?: string;
    newestFailure?: string;
  }> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return {
        totalFailed: 0,
        totalRecovered: 0,
        totalRetrying: 0,
      };
    }

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('get_dlq_stats', {
            p_queue_name: queue || null,
            p_hours_back: hoursBack,
          });
        },
        'getDLQStats'
      );

      if (error) throw error;

      if (!data || data.length === 0) {
        return {
          totalFailed: 0,
          totalRecovered: 0,
          totalRetrying: 0,
        };
      }

      const stats = data[0] as any;
      return {
        totalFailed: Number(stats.total_failed || 0),
        totalRecovered: Number(stats.total_recovered || 0),
        totalRetrying: Number(stats.total_retrying || 0),
        oldestFailure: stats.oldest_failure || undefined,
        newestFailure: stats.newest_failure || undefined,
      };
    } catch (error) {
      console.error('Error getting DLQ stats:', error);
      return {
        totalFailed: 0,
        totalRecovered: 0,
        totalRetrying: 0,
      };
    }
  }

  /**
   * Check if queue service is healthy
   */
  async isHealthy(): Promise<boolean> {
    try {
      const isHealthy = await SupabaseService.isHealthy();
      if (!isHealthy) {
        console.warn('Queue service health check failed: Supabase is not healthy');
      }
      return isHealthy;
    } catch (error: any) {
      console.error('Queue service health check error:', {
        error: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
      return false;
    }
  }

  /**
   * Graceful shutdown
   */
  async close(): Promise<void> {
    this.isShuttingDown = true;
    await this.stopAllConsumers();
    console.log('Supabase queue service closed gracefully');
  }
}

export const supabaseQueue = new SupabaseQueueService();

