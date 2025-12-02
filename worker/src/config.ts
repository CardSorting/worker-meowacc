/**
 * Production-ready configuration management with validation
 * Supports environment-based configuration with defaults and validation
 */

export interface WorkerConfig {
  // Server configuration
  port: number;
  nodeEnv: string;
  
  // RabbitMQ configuration
  rabbitMQ: {
    url: string;
    prefetch: {
      analyze: number;
      generate: number;
    };
    concurrency: {
      analyze: number;
      generate: number;
    };
    maxRetries: number;
    retryDelay: number;
    retryBackoff: number;
  };
  
  // Redis configuration
  redis: {
    url: string;
    enabled: boolean;
  };
  
  // Gemini API configuration
  gemini: {
    apiKey: string;
    imageModel: string;
    analysisModel: string;
    maxRetries: number;
    retryDelay: number;
    timeout: number;
    rateLimitRetryDelay: number;
  };
  
  // Worker configuration
  worker: {
    shutdownTimeout: number;
    healthCheckInterval: number;
    maxProcessingTime: number;
    enableMetrics: boolean;
    enableTracing: boolean;
  };
  
  // Security configuration
  security: {
    maxMessageSize: number;
    enableInputValidation: boolean;
    enableRateLimiting: boolean;
  };
  
  // Monitoring configuration
  monitoring: {
    enableDetailedMetrics: boolean;
    metricsExportInterval: number;
    logLevel: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  };
}

/**
 * Validate configuration values
 */
function validateConfig(config: Partial<WorkerConfig>): void {
  const errors: string[] = [];
  
  // Validate required fields
  if (!config.rabbitMQ?.url) {
    errors.push('CLOUDAMQP_URL is required');
  }
  
  if (!config.redis?.url && config.redis?.enabled !== false) {
    errors.push('REDIS_URL is required (or set REDIS_ENABLED=false)');
  }
  
  if (!config.gemini?.apiKey) {
    errors.push('GEMINI_API_KEY is required');
  }
  
  // Validate numeric ranges
  if (config.port && (config.port < 1 || config.port > 65535)) {
    errors.push(`PORT must be between 1 and 65535, got ${config.port}`);
  }
  
  if (config.worker?.shutdownTimeout && config.worker.shutdownTimeout < 0) {
    errors.push('WORKER_SHUTDOWN_TIMEOUT must be >= 0');
  }
  
  if (config.rabbitMQ?.prefetch?.analyze && config.rabbitMQ.prefetch.analyze < 1) {
    errors.push('RABBITMQ_PREFETCH_ANALYZE must be >= 1');
  }
  
  if (config.rabbitMQ?.prefetch?.generate && config.rabbitMQ.prefetch.generate < 1) {
    errors.push('RABBITMQ_PREFETCH_GENERATE must be >= 1');
  }
  
  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): WorkerConfig {
  const config: WorkerConfig = {
    port: parseInt(process.env.PORT || '8080', 10),
    nodeEnv: process.env.NODE_ENV || 'production',
    
    rabbitMQ: {
      url: process.env.CLOUDAMQP_URL || '',
      prefetch: {
        analyze: parseInt(process.env.RABBITMQ_PREFETCH_ANALYZE || '2', 10),
        generate: parseInt(process.env.RABBITMQ_PREFETCH_GENERATE || '1', 10),
      },
      concurrency: {
        analyze: parseInt(process.env.RABBITMQ_CONCURRENCY_ANALYZE || '2', 10),
        generate: parseInt(process.env.RABBITMQ_CONCURRENCY_GENERATE || '1', 10),
      },
      maxRetries: parseInt(process.env.RABBITMQ_MAX_RETRIES || '3', 10),
      retryDelay: parseInt(process.env.RABBITMQ_RETRY_DELAY || '1000', 10),
      retryBackoff: parseFloat(process.env.RABBITMQ_RETRY_BACKOFF || '2', 10),
    },
    
    redis: {
      url: process.env.REDIS_URL || '',
      enabled: process.env.REDIS_ENABLED !== 'false',
    },
    
    gemini: {
      apiKey: process.env.GEMINI_API_KEY || process.env.API_KEY || '',
      imageModel: process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image',
      analysisModel: process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3-pro-preview',
      maxRetries: parseInt(process.env.GEMINI_MAX_RETRIES || '3', 10),
      retryDelay: parseInt(process.env.GEMINI_RETRY_DELAY || '1000', 10),
      timeout: parseInt(process.env.GEMINI_TIMEOUT || '120000', 10),
      rateLimitRetryDelay: parseInt(process.env.GEMINI_RATE_LIMIT_RETRY_DELAY || '5000', 10),
    },
    
    worker: {
      shutdownTimeout: parseInt(process.env.WORKER_SHUTDOWN_TIMEOUT || '30000', 10),
      healthCheckInterval: parseInt(process.env.WORKER_HEALTH_CHECK_INTERVAL || '30000', 10),
      maxProcessingTime: parseInt(process.env.WORKER_MAX_PROCESSING_TIME || '900000', 10), // 15 minutes
      enableMetrics: process.env.WORKER_ENABLE_METRICS !== 'false',
      enableTracing: process.env.WORKER_ENABLE_TRACING === 'true',
    },
    
    security: {
      maxMessageSize: parseInt(process.env.MAX_MESSAGE_SIZE || '1048576', 10), // 1MB default
      enableInputValidation: process.env.ENABLE_INPUT_VALIDATION !== 'false',
      enableRateLimiting: process.env.ENABLE_RATE_LIMITING === 'true',
    },
    
    monitoring: {
      enableDetailedMetrics: process.env.ENABLE_DETAILED_METRICS === 'true',
      metricsExportInterval: parseInt(process.env.METRICS_EXPORT_INTERVAL || '60000', 10),
      logLevel: (process.env.LOG_LEVEL || 'INFO') as WorkerConfig['monitoring']['logLevel'],
    },
  };
  
  // Validate configuration
  validateConfig(config);
  
  return config;
}

// Export singleton config instance
let configInstance: WorkerConfig | null = null;

export function getConfig(): WorkerConfig {
  if (!configInstance) {
    configInstance = loadConfig();
  }
  return configInstance;
}

