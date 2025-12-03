/**
 * Metrics and Observability Service
 * 
 * Provides structured logging and performance metrics recording.
 * Integrates with Supabase performance_metrics table for persistent storage.
 */

import { SupabaseService } from './supabase.js';

export interface MetricTags {
  queue_name?: string;
  user_id?: string;
  job_type?: string;
  operation?: string;
  [key: string]: string | number | boolean | undefined;
}

export interface LogContext {
  jobId?: string;
  userId?: string;
  correlationId?: string;
  operation?: string;
  [key: string]: any;
}

class MetricsService {
  private static readonly BATCH_SIZE = 10;
  private static readonly FLUSH_INTERVAL = 30000; // 30 seconds
  private static readonly METRIC_TTL = 2592000000; // 30 days in milliseconds

  private metricBuffer: Array<{
    type: string;
    name: string;
    value: number;
    tags?: MetricTags;
    timestamp: Date;
  }> = [];
  private flushInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.startPeriodicFlush();
  }

  /**
   * Record a performance metric
   */
  recordMetric(
    type: string,
    name: string,
    value: number,
    tags?: MetricTags
  ): void {
    const metric = {
      type,
      name,
      value,
      tags,
      timestamp: new Date(),
    };

    this.metricBuffer.push(metric);

    // Flush if buffer is full
    if (this.metricBuffer.length >= MetricsService.BATCH_SIZE) {
      this.flushMetrics();
    }
  }

  /**
   * Record query latency
   */
  recordQueryLatency(queryName: string, latencyMs: number, tags?: MetricTags): void {
    this.recordMetric('query_latency', queryName, latencyMs, tags);
  }

  /**
   * Record storage operation latency
   */
  recordStorageLatency(operation: string, latencyMs: number, tags?: MetricTags): void {
    this.recordMetric('storage_operation', operation, latencyMs, tags);
  }

  /**
   * Record queue operation latency
   */
  recordQueueLatency(operation: string, latencyMs: number, tags?: MetricTags): void {
    this.recordMetric('queue_operation', operation, latencyMs, tags);
  }

  /**
   * Record queue depth
   */
  recordQueueDepth(queueName: string, depth: number): void {
    this.recordMetric('queue_depth', queueName, depth, { queue_name: queueName });
  }

  /**
   * Record error count
   */
  recordError(errorType: string, errorName: string, tags?: MetricTags): void {
    this.recordMetric('error', errorName, 1, { ...tags, error_type: errorType });
  }

  /**
   * Record cache hit/miss
   */
  recordCacheOperation(operation: 'hit' | 'miss', cacheKey: string): void {
    this.recordMetric('cache_operation', operation, 1, { cache_key: cacheKey });
  }

  /**
   * Flush buffered metrics to database
   */
  async flushMetrics(): Promise<void> {
    if (this.metricBuffer.length === 0) {
      return;
    }

    const metricsToFlush = [...this.metricBuffer];
    this.metricBuffer = [];

    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      // If Supabase is not available, log warning and keep metrics in buffer
      console.warn('Supabase not available, metrics not flushed');
      this.metricBuffer.unshift(...metricsToFlush);
      return;
    }

    try {
      // Batch insert metrics
      const inserts = metricsToFlush.map(metric => ({
        metric_type: metric.type,
        metric_name: metric.name,
        value: metric.value,
        tags: metric.tags || null,
        timestamp: metric.timestamp.toISOString(),
      }));

      await SupabaseService.executeWithCircuitBreaker(
        async () => {
          const { error } = await supabase
            .from('performance_metrics')
            .insert(inserts);

          if (error) throw error;
        },
        'flushMetrics'
      );
    } catch (error) {
      console.error('Error flushing metrics:', error);
      // Put metrics back in buffer (up to buffer size limit)
      if (this.metricBuffer.length + metricsToFlush.length <= MetricsService.BATCH_SIZE * 2) {
        this.metricBuffer.unshift(...metricsToFlush);
      }
    }
  }

  /**
   * Start periodic metric flushing
   */
  private startPeriodicFlush(): void {
    if (this.flushInterval) {
      return;
    }

    this.flushInterval = setInterval(() => {
      this.flushMetrics().catch(error => {
        console.error('Error in periodic metric flush:', error);
      });
    }, MetricsService.FLUSH_INTERVAL);
  }

  /**
   * Stop periodic flushing
   */
  stopPeriodicFlush(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
  }

  /**
   * Get performance metrics summary
   */
  async getMetricsSummary(
    metricType: string,
    metricName?: string,
    hoursBack: number = 24
  ): Promise<{
    avgValue: number;
    minValue: number;
    maxValue: number;
    p50Value: number;
    p95Value: number;
    p99Value: number;
    count: number;
  } | null> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      return null;
    }

    try {
      const { data, error } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.rpc('get_performance_metrics_summary', {
            p_metric_type: metricType,
            p_metric_name: metricName || null,
            p_hours_back: hoursBack,
          });
        },
        'getMetricsSummary'
      );

      if (error) throw error;

      if (!data || data.length === 0) {
        return null;
      }

      const result = data[0] as any;
      return {
        avgValue: Number(result.avg_value || 0),
        minValue: Number(result.min_value || 0),
        maxValue: Number(result.max_value || 0),
        p50Value: Number(result.p50_value || 0),
        p95Value: Number(result.p95_value || 0),
        p99Value: Number(result.p99_value || 0),
        count: Number(result.count || 0),
      };
    } catch (error) {
      console.error('Error getting metrics summary:', error);
      return null;
    }
  }

  /**
   * Structured logging with context
   */
  log(level: 'info' | 'warn' | 'error', message: string, context?: LogContext): void {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...context,
    };

    // Format log entry
    const logLine = JSON.stringify(logEntry);

    // Output to console with appropriate level
    switch (level) {
      case 'info':
        console.log(logLine);
        break;
      case 'warn':
        console.warn(logLine);
        break;
      case 'error':
        console.error(logLine);
        // Record error metric
        this.recordError('application_error', context?.operation || 'unknown', {
          error_message: message,
          ...context,
        });
        break;
    }
  }

  /**
   * Flush all metrics and stop periodic flushing
   */
  async shutdown(): Promise<void> {
    this.stopPeriodicFlush();
    await this.flushMetrics();
  }
}

// Singleton instance
export const metricsService = new MetricsService();

// Export for testing or advanced usage
export { MetricsService };

// Helper function to measure execution time
export async function measureExecution<T>(
  metricName: string,
  metricType: string,
  fn: () => Promise<T>,
  tags?: MetricTags
): Promise<T> {
  const startTime = Date.now();
  try {
    const result = await fn();
    const latency = Date.now() - startTime;
    metricsService.recordMetric(metricType, metricName, latency, tags);
    return result;
  } catch (error) {
    const latency = Date.now() - startTime;
    metricsService.recordMetric(metricType, `${metricName}_error`, latency, tags);
    metricsService.recordError('execution_error', metricName, tags);
    throw error;
  }
}

