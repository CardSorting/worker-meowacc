/**
 * Distributed tracing utilities for production observability
 * Provides request tracing, span tracking, and correlation across services
 */

export interface TraceContext {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  correlationId?: string;
  jobId?: string;
  messageId?: string;
  [key: string]: any;
}

export interface Span {
  spanId: string;
  traceId: string;
  name: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  tags: Record<string, string | number | boolean>;
  logs: Array<{ timestamp: number; message: string; level: string }>;
}

class TracingService {
  private enabled: boolean;
  private spans: Map<string, Span> = new Map();
  private readonly maxSpans = 1000; // Keep last 1000 spans

  constructor() {
    this.enabled = process.env.WORKER_ENABLE_TRACING === 'true';
  }

  /**
   * Generate a new trace ID
   */
  generateTraceId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
  }

  /**
   * Generate a new span ID
   */
  generateSpanId(): string {
    return Math.random().toString(36).substring(2, 15);
  }

  /**
   * Create a new trace context
   */
  createTraceContext(
    correlationId?: string,
    jobId?: string,
    messageId?: string,
    parentContext?: TraceContext
  ): TraceContext {
    const traceId = parentContext?.traceId || this.generateTraceId();
    const spanId = this.generateSpanId();
    
    return {
      traceId,
      spanId,
      parentSpanId: parentContext?.spanId,
      correlationId: correlationId || parentContext?.correlationId,
      jobId: jobId || parentContext?.jobId,
      messageId: messageId || parentContext?.messageId,
    };
  }

  /**
   * Start a new span
   */
  startSpan(
    name: string,
    context: TraceContext,
    tags: Record<string, string | number | boolean> = {}
  ): string {
    if (!this.enabled) {
      return context.spanId;
    }

    const span: Span = {
      spanId: context.spanId,
      traceId: context.traceId,
      name,
      startTime: Date.now(),
      tags: {
        ...tags,
        correlationId: context.correlationId || '',
        jobId: context.jobId || '',
        messageId: context.messageId || '',
      },
      logs: [],
    };

    this.spans.set(context.spanId, span);

    // Clean up old spans
    if (this.spans.size > this.maxSpans) {
      const oldestSpan = Array.from(this.spans.values())
        .sort((a, b) => (a.startTime || 0) - (b.startTime || 0))[0];
      if (oldestSpan) {
        this.spans.delete(oldestSpan.spanId);
      }
    }

    return context.spanId;
  }

  /**
   * End a span
   */
  endSpan(spanId: string, tags: Record<string, string | number | boolean> = {}): void {
    if (!this.enabled) {
      return;
    }

    const span = this.spans.get(spanId);
    if (!span) {
      return;
    }

    span.endTime = Date.now();
    span.duration = span.endTime - span.startTime;
    Object.assign(span.tags, tags);
  }

  /**
   * Add a log entry to a span
   */
  logSpan(
    spanId: string,
    message: string,
    level: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL' = 'INFO'
  ): void {
    if (!this.enabled) {
      return;
    }

    const span = this.spans.get(spanId);
    if (!span) {
      return;
    }

    span.logs.push({
      timestamp: Date.now(),
      message,
      level,
    });
  }

  /**
   * Get span by ID
   */
  getSpan(spanId: string): Span | undefined {
    return this.spans.get(spanId);
  }

  /**
   * Get all spans for a trace
   */
  getSpansByTraceId(traceId: string): Span[] {
    return Array.from(this.spans.values()).filter(span => span.traceId === traceId);
  }

  /**
   * Get trace summary
   */
  getTraceSummary(traceId: string): {
    traceId: string;
    spans: Span[];
    totalDuration: number;
    rootSpan?: Span;
  } {
    const spans = this.getSpansByTraceId(traceId);
    const rootSpan = spans.find(span => !span.tags.parentSpanId);
    const totalDuration = spans.reduce((sum, span) => sum + (span.duration || 0), 0);

    return {
      traceId,
      spans,
      totalDuration,
      rootSpan,
    };
  }

  /**
   * Clear old spans
   */
  clearOldSpans(maxAge: number = 3600000): void {
    const now = Date.now();
    for (const [spanId, span] of this.spans.entries()) {
      if (span.endTime && now - span.endTime > maxAge) {
        this.spans.delete(spanId);
      }
    }
  }

  /**
   * Export spans in OpenTelemetry format (simplified)
   */
  exportSpans(traceId?: string): any[] {
    const spansToExport = traceId
      ? this.getSpansByTraceId(traceId)
      : Array.from(this.spans.values());

    return spansToExport.map(span => ({
      traceId: span.traceId,
      spanId: span.spanId,
      parentSpanId: span.tags.parentSpanId as string | undefined,
      name: span.name,
      startTime: span.startTime,
      endTime: span.endTime,
      duration: span.duration,
      tags: span.tags,
      logs: span.logs,
    }));
  }
}

// Export singleton instance
export const tracing = new TracingService();

/**
 * Trace decorator for async functions
 */
export function trace<T extends (...args: any[]) => Promise<any>>(
  name: string,
  fn: T
): T {
  return (async (...args: any[]) => {
    const context = tracing.createTraceContext();
    const spanId = tracing.startSpan(name, context);
    
    try {
      tracing.logSpan(spanId, `Starting ${name}`, 'INFO');
      const result = await fn(...args);
      tracing.logSpan(spanId, `Completed ${name}`, 'INFO');
      tracing.endSpan(spanId, { success: true });
      return result;
    } catch (error: any) {
      tracing.logSpan(spanId, `Failed ${name}: ${error.message}`, 'ERROR');
      tracing.endSpan(spanId, { success: false, error: error.message });
      throw error;
    }
  }) as T;
}

