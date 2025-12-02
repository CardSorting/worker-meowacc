/**
 * Enhanced metrics collection for production monitoring
 * Tracks performance, errors, and system health
 */

export interface Metrics {
  // Job processing metrics
  jobs: {
    total: number;
    succeeded: number;
    failed: number;
    retried: number;
    processing: number;
    byType: {
      analyze: number;
      generate: number;
    };
  };
  
  // Performance metrics
  performance: {
    averageProcessingTime: number;
    p50ProcessingTime: number;
    p95ProcessingTime: number;
    p99ProcessingTime: number;
    maxProcessingTime: number;
    minProcessingTime: number;
  };
  
  // Error metrics
  errors: {
    total: number;
    byType: Map<string, number>;
    byCode: Map<string, number>;
    recent: Array<{ timestamp: string; error: string; jobId: string }>;
  };
  
  // System metrics
  system: {
    memoryUsage: NodeJS.MemoryUsage;
    uptime: number;
    activeConnections: number;
    queueDepth: {
      analyze: number;
      generate: number;
    };
  };
  
  // API metrics
  api: {
    calls: number;
    successes: number;
    failures: number;
    averageLatency: number;
    rateLimitHits: number;
  };
}

class MetricsCollector {
  private metrics: Metrics;
  private processingTimes: number[] = [];
  private readonly maxProcessingTimes = 1000; // Keep last 1000 for percentile calculation
  private readonly maxRecentErrors = 100;
  private startTime: number = Date.now();
  private jobStartTimes: Map<string, number> = new Map(); // Track job start times
  private monitoring: { enableDetailedMetrics: boolean } = {
    enableDetailedMetrics: process.env.ENABLE_DETAILED_METRICS === 'true',
  };

  constructor() {
    this.metrics = {
      jobs: {
        total: 0,
        succeeded: 0,
        failed: 0,
        retried: 0,
        processing: 0,
        byType: {
          analyze: 0,
          generate: 0,
        },
      },
      performance: {
        averageProcessingTime: 0,
        p50ProcessingTime: 0,
        p95ProcessingTime: 0,
        p99ProcessingTime: 0,
        maxProcessingTime: 0,
        minProcessingTime: Infinity,
      },
      errors: {
        total: 0,
        byType: new Map(),
        byCode: new Map(),
        recent: [],
      },
      system: {
        memoryUsage: process.memoryUsage(),
        uptime: 0,
        activeConnections: 0,
        queueDepth: {
          analyze: 0,
          generate: 0,
        },
      },
      api: {
        calls: 0,
        successes: 0,
        failures: 0,
        averageLatency: 0,
        rateLimitHits: 0,
      },
    };
  }

  /**
   * Record job start
   */
  recordJobStart(type: 'analyze' | 'generate', jobId?: string): void {
    this.metrics.jobs.total++;
    this.metrics.jobs.processing++;
    this.metrics.jobs.byType[type]++;
    
    // Track job start time for processing time calculation
    if (jobId && this.monitoring.enableDetailedMetrics) {
      this.jobStartTimes.set(jobId, Date.now());
    }
  }

  /**
   * Record job completion
   */
  recordJobComplete(type: 'analyze' | 'generate', processingTime: number, success: boolean, jobId?: string): void {
    this.metrics.jobs.processing--;
    
    if (success) {
      this.metrics.jobs.succeeded++;
    } else {
      this.metrics.jobs.failed++;
    }
    
    // Record processing time
    this.recordProcessingTime(processingTime);
    
    // Clean up job start time tracking
    if (jobId) {
      this.jobStartTimes.delete(jobId);
    }
  }

  /**
   * Record job retry
   */
  recordJobRetry(): void {
    this.metrics.jobs.retried++;
  }

  /**
   * Record processing time for percentile calculation
   */
  private recordProcessingTime(time: number): void {
    this.processingTimes.push(time);
    
    // Keep only last N processing times
    if (this.processingTimes.length > this.maxProcessingTimes) {
      this.processingTimes.shift();
    }
    
    // Update min/max
    if (time > this.metrics.performance.maxProcessingTime) {
      this.metrics.performance.maxProcessingTime = time;
    }
    if (time < this.metrics.performance.minProcessingTime) {
      this.metrics.performance.minProcessingTime = time;
    }
    
    // Calculate percentiles
    this.calculatePercentiles();
  }

  /**
   * Calculate percentiles from processing times
   */
  private calculatePercentiles(): void {
    if (this.processingTimes.length === 0) {
      return;
    }
    
    const sorted = [...this.processingTimes].sort((a, b) => a - b);
    const len = sorted.length;
    
    // Calculate average
    const sum = sorted.reduce((a, b) => a + b, 0);
    this.metrics.performance.averageProcessingTime = sum / len;
    
    // Calculate percentiles
    this.metrics.performance.p50ProcessingTime = sorted[Math.floor(len * 0.5)];
    this.metrics.performance.p95ProcessingTime = sorted[Math.floor(len * 0.95)];
    this.metrics.performance.p99ProcessingTime = sorted[Math.floor(len * 0.99)];
  }

  /**
   * Record error with enhanced categorization
   */
  recordError(error: Error, jobId: string, errorType?: string, errorCode?: string, errorCategory?: string): void {
    this.metrics.errors.total++;
    
    // Track by type
    const errorTypeName = errorType || error.name || 'Unknown';
    const current = this.metrics.errors.byType.get(errorTypeName) || 0;
    this.metrics.errors.byType.set(errorTypeName, current + 1);
    
    // Track by code
    if (errorCode) {
      const currentCode = this.metrics.errors.byCode.get(errorCode) || 0;
      this.metrics.errors.byCode.set(errorCode, currentCode + 1);
    }
    
    // Track by category if provided
    if (errorCategory) {
      const categoryKey = `category:${errorCategory}`;
      const currentCategory = this.metrics.errors.byType.get(categoryKey) || 0;
      this.metrics.errors.byType.set(categoryKey, currentCategory + 1);
    }
    
    // Add to recent errors with enhanced metadata
    this.metrics.errors.recent.push({
      timestamp: new Date().toISOString(),
      error: error.message,
      jobId,
      ...(errorType && { errorType }),
      ...(errorCode && { errorCode }),
      ...(errorCategory && { errorCategory }),
    });
    
    // Keep only last N errors
    if (this.metrics.errors.recent.length > this.maxRecentErrors) {
      this.metrics.errors.recent.shift();
    }
  }

  /**
   * Record API call
   */
  recordApiCall(success: boolean, latency: number, rateLimited: boolean = false): void {
    this.metrics.api.calls++;
    
    if (success) {
      this.metrics.api.successes++;
    } else {
      this.metrics.api.failures++;
    }
    
    if (rateLimited) {
      this.metrics.api.rateLimitHits++;
    }
    
    // Update average latency (exponential moving average)
    const alpha = 0.1;
    this.metrics.api.averageLatency = 
      this.metrics.api.averageLatency === 0
        ? latency
        : alpha * latency + (1 - alpha) * this.metrics.api.averageLatency;
  }

  /**
   * Update system metrics
   */
  updateSystemMetrics(queueDepth: { analyze: number; generate: number }, activeConnections: number): void {
    this.metrics.system.memoryUsage = process.memoryUsage();
    this.metrics.system.uptime = Date.now() - this.startTime;
    this.metrics.system.activeConnections = activeConnections;
    this.metrics.system.queueDepth = queueDepth;
  }

  /**
   * Get current metrics snapshot
   */
  getMetrics(): Readonly<Metrics> {
    // Update system metrics before returning
    this.updateSystemMetrics(
      this.metrics.system.queueDepth,
      this.metrics.system.activeConnections
    );
    
    // Return deep copy to prevent external modification
    return JSON.parse(JSON.stringify({
      ...this.metrics,
      errors: {
        ...this.metrics.errors,
        byType: Object.fromEntries(this.metrics.errors.byType),
        byCode: Object.fromEntries(this.metrics.errors.byCode),
      },
    }));
  }

  /**
   * Reset metrics (useful for testing)
   */
  reset(): void {
    this.metrics.jobs.total = 0;
    this.metrics.jobs.succeeded = 0;
    this.metrics.jobs.failed = 0;
    this.metrics.jobs.retried = 0;
    this.metrics.jobs.processing = 0;
    this.metrics.jobs.byType.analyze = 0;
    this.metrics.jobs.byType.generate = 0;
    this.processingTimes = [];
    this.metrics.errors.total = 0;
    this.metrics.errors.byType.clear();
    this.metrics.errors.byCode.clear();
    this.metrics.errors.recent = [];
    this.metrics.api.calls = 0;
    this.metrics.api.successes = 0;
    this.metrics.api.failures = 0;
    this.metrics.api.averageLatency = 0;
    this.metrics.api.rateLimitHits = 0;
    this.startTime = Date.now();
  }
}

// Export singleton instance
export const metrics = new MetricsCollector();

