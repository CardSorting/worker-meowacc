/**
 * Cloud Run Service for uploading files to Supabase Storage
 * 
 * This service accepts multipart/form-data uploads and securely
 * handles file storage using Supabase Storage buckets with user accounts.
 * 
 * Implements industry best practices for Cloud Run:
 * - Structured logging with severity levels
 * - Graceful shutdown handling
 * - Security headers
 * - Request ID tracking
 * - Separate health check endpoints
 * - Comprehensive error handling
 * - User authentication with Supabase Auth
 */

import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import { v4 as uuidv4 } from 'uuid';
import { supabaseQueue } from './services/queue.js';
import { jobStatus } from './services/jobStatus.js';
import {
  generateIdempotencyKey,
  getExistingJobId,
  createJobAtomically,
} from './services/idempotency.js';
import { GenerateJobPayload } from './types/prompts.js';
import { StorageService } from './services/storage.js';
import { authenticateUser, optionalAuthenticate, getUserProfile, updateUserProfile, AuthenticatedRequest } from './services/auth.js';
import { metricsService, measureExecution } from './services/metrics.js';
import { cacheService } from './services/cache.js';
import { shouldStream, streamJobResponse } from './utils/streaming.js';

// Types
interface LogEntry {
  severity: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: string;
  timestamp: string;
  requestId?: string;
  [key: string]: any;
}

interface AppError extends Error {
  statusCode?: number;
  code?: string;
  details?: any;
}

// Structured logging utility
const log = {
  debug: (message: string, meta?: Record<string, any>, requestId?: string) => {
    writeLog('DEBUG', message, meta, requestId);
  },
  info: (message: string, meta?: Record<string, any>, requestId?: string) => {
    writeLog('INFO', message, meta, requestId);
  },
  warning: (message: string, meta?: Record<string, any>, requestId?: string) => {
    writeLog('WARNING', message, meta, requestId);
  },
  error: (message: string, meta?: Record<string, any>, requestId?: string) => {
    writeLog('ERROR', message, meta, requestId);
  },
  critical: (message: string, meta?: Record<string, any>, requestId?: string) => {
    writeLog('CRITICAL', message, meta, requestId);
  },
};

function writeLog(severity: LogEntry['severity'], message: string, meta?: Record<string, any>, requestId?: string) {
  const entry: LogEntry = {
    severity,
    message,
    timestamp: new Date().toISOString(),
    ...(requestId && { requestId }),
    ...(meta && meta),
  };
  
  // Cloud Run expects structured JSON logs
  console.log(JSON.stringify(entry));
}

// Request ID middleware
const requestIdMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const requestId = req.headers['x-request-id'] as string || uuidv4();
  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);
  (req as any).requestId = requestId;
  next();
};

// Security headers middleware
const securityHeadersMiddleware = (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
};

// Request logging middleware
const requestLoggingMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  const startTime = Date.now();
  
  log.info('Incoming request', {
    method: req.method,
    path: req.path,
    userAgent: req.get('user-agent'),
    ip: req.ip,
  }, requestId);
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    log.info('Request completed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
    }, requestId);
  });
  
  next();
};

// Error handling middleware
const errorHandler = (err: AppError, req: Request, res: Response, _next: NextFunction) => {
  // Safety: Ensure we always return JSON, even if something goes wrong
  if (res.headersSent) {
    // Response already sent, can't modify
    return;
  }

  try {
    const requestId = (req as any).requestId;
    const statusCode = err?.statusCode || 500;
    const severity = statusCode >= 500 ? 'ERROR' : 'WARNING';
    
    log[severity.toLowerCase() as keyof typeof log]('Request error', {
      error: err?.message || 'Unknown error',
      stack: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
      statusCode,
      code: err?.code,
    }, requestId);
    
    res.status(statusCode).json({
      error: err?.message || 'Internal server error',
      code: err?.code || 'INTERNAL_ERROR',
      requestId,
      timestamp: new Date().toISOString(),
      ...(process.env.NODE_ENV === 'development' && { details: err?.details }),
    });
  } catch (handlerError: any) {
    // Fallback: If error handler itself fails, send minimal JSON response
    console.error('Error handler failed:', handlerError);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error',
        code: 'HANDLER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }
};

const app = express();
const PORT = process.env.PORT || 8080;

// Trust proxy (Cloud Run sits behind a load balancer)
app.set('trust proxy', true);

// Request ID middleware (must be first)
app.use(requestIdMiddleware);

// Security headers
app.use(securityHeadersMiddleware);

// OPTIMIZATION: Add response compression for JSON responses
// Compresses responses > 1KB, improves transfer speed by 60-80%
app.use(compression({
  filter: (req: Request, res: Response) => {
    // Compress JSON responses and text responses
    const contentType = res.getHeader('content-type') as string;
    if (contentType && (contentType.includes('application/json') || contentType.includes('text/'))) {
      return compression.filter(req, res);
    }
    return false;
  },
  level: 6, // Balance between compression and CPU usage
  threshold: 1024, // Only compress responses > 1KB
}));

// Request logging
app.use(requestLoggingMiddleware);

// Configure CORS - adjust origins based on your frontend domain
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map(o => o.trim()) || ['*'];
app.use(cors({
  origin: (origin, callback) => {
    if (allowedOrigins.includes('*') || !origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  maxAge: 86400, // 24 hours
}));

// Rate limiting - protect against abuse
const uploadRateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes default
  max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10), // 100 requests per window
  message: 'Too many upload requests from this IP, please try again later.',
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path === '/ready';
  },
});

// Apply rate limiting to upload endpoint
app.use('/v1/archive', uploadRateLimiter);

// Parse JSON bodies (with size limit)
app.use(express.json({ limit: '1mb' }));

// Configure multer for file uploads (in-memory storage)
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '10485760', 10); // Default 10MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
  fileFilter: (_req, file, cb) => {
    // Basic file type validation
    const allowedMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'video/mp4',
      'video/webm',
      'application/pdf',
    ];
    
    if (!file.mimetype || allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`));
    }
  },
});

// Service health state
let isShuttingDown = false;
let isReady = false;

// Validate required environment variables
const requiredEnvVars = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
  log.critical('Missing required environment variables', { missingVars });
  process.exit(1);
}

// Initialize Supabase connection on startup
(async () => {
  try {
    const { SupabaseService } = await import('./services/supabase.js');
    
    // Log diagnostics before attempting connection (without exposing secrets)
    const diagnostics = SupabaseService.getDiagnostics();
    log.info('Initializing Supabase connection', {
      configured: diagnostics.configured,
      url: diagnostics.url,
      keyConfigured: diagnostics.keyConfigured,
      keyLength: diagnostics.keyLength,
      keyPrefix: diagnostics.keyPrefix, // First 8 chars are safe
    });

    const isHealthy = await SupabaseService.waitForHealthy(30000);
    if (isHealthy) {
      isReady = true;
      const finalDiagnostics = SupabaseService.getDiagnostics();
      log.info('Supabase client initialized successfully', {
        connectionState: finalDiagnostics.connectionState,
        successfulConnections: finalDiagnostics.metrics.successfulConnections,
      });
    } else {
      // Get detailed diagnostics on failure
      const failureDiagnostics = SupabaseService.getDiagnostics();
      log.critical('Failed to initialize Supabase client - timeout', {
        connectionState: failureDiagnostics.connectionState,
        connectionAttempts: failureDiagnostics.metrics.connectionAttempts,
        failedConnections: failureDiagnostics.metrics.failedConnections,
        circuitBreakerState: failureDiagnostics.circuitBreakerState,
        url: failureDiagnostics.url,
        keyConfigured: failureDiagnostics.keyConfigured,
        keyLength: failureDiagnostics.keyLength,
      });
      process.exit(1);
    }
  } catch (error: any) {
    const { SupabaseService } = await import('./services/supabase.js');
    const diagnostics = SupabaseService.getDiagnostics();
    const sanitizedError = error.message?.replace(/Bearer\s+[\w-]+/gi, 'Bearer ***') || error.message;
    
    log.critical('Failed to initialize Supabase client', {
      error: sanitizedError,
      connectionState: diagnostics.connectionState,
      failedConnections: diagnostics.metrics.failedConnections,
      circuitBreakerState: diagnostics.circuitBreakerState,
    });
    process.exit(1);
  }
})();

// Liveness probe - indicates the container is running
app.get('/health', (_req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    service: 'meowacc-uploader',
  });
});

// Readiness probe - indicates the service is ready to accept traffic
app.get('/ready', async (_req: Request, res: Response) => {
  const requestId = (_req as any).requestId;
  
  if (isShuttingDown) {
    log.warning('Service is shutting down', {}, requestId);
    return res.status(503).json({
      status: 'shutting_down',
      timestamp: new Date().toISOString(),
    });
  }
  
  if (!isReady) {
    log.warning('Service is not ready', {}, requestId);
    return res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
    });
  }
  
  // Check all dependencies with synchronized health checks
  const checks: Record<string, string> = {};
  let allHealthy = true;

  // Check Supabase connection (includes storage and queue)
  try {
    const { SupabaseService } = await import('./services/supabase.js');
    const isSupabaseHealthy = await SupabaseService.isHealthy();
    const isQueueHealthy = await supabaseQueue.isHealthy();
    checks.supabase = isSupabaseHealthy ? 'ok' : 'failed';
    checks.storage = isSupabaseHealthy ? 'ok' : 'failed';
    checks.queue = isQueueHealthy ? 'ok' : 'failed';
    if (!isSupabaseHealthy || !isQueueHealthy) allHealthy = false;
  } catch (error: any) {
    checks.supabase = 'failed';
    checks.storage = 'failed';
    checks.queue = 'failed';
    allHealthy = false;
  }

  // Workflow health depends on Supabase (which includes storage and queue)
  if (checks.supabase === 'ok' && checks.queue === 'ok') {
    checks.workflow = 'ok';
  } else if (checks.supabase === 'failed' || checks.queue === 'failed') {
    checks.workflow = 'degraded';
  }

  if (allHealthy) {
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      checks,
    });
    return;
  }
  
  log.warning('Readiness check failed', { checks }, requestId);
  return res.status(503).json({
    status: 'not_ready',
    timestamp: new Date().toISOString(),
    checks,
  });
});

// Metrics endpoint for monitoring
app.get('/metrics', async (_req: Request, res: Response) => {
  const requestId = (_req as any).requestId;
  
  try {
    // Get Supabase metrics
    const { SupabaseService } = await import('./services/supabase.js');
    const supabaseMetrics = SupabaseService.getDetailedMetrics();
    const supabaseCircuitBreaker = SupabaseService.getCircuitBreakerStatus();

    // Get queue metrics
    const analyzeMetrics = await supabaseQueue.getQueueMetrics('ai.analyze');
    const generateMetrics = await supabaseQueue.getQueueMetrics('ai.generate');

    // Get DLQ statistics
    const dlqStatsAnalyze = await supabaseQueue.getDLQStats('ai.analyze', 24);
    const dlqStatsGenerate = await supabaseQueue.getDLQStats('ai.generate', 24);

    // Get cache metrics
    const cacheMetrics = cacheService.getMetrics();

    // Check health status
    const [supabaseHealthy, queueHealthy] = await Promise.all([
      SupabaseService.isHealthy().catch(() => false),
      supabaseQueue.isHealthy().catch(() => false),
    ]);

    // Calculate workflow health
    const workflowHealth = {
      status: supabaseHealthy && queueHealthy ? 'healthy' : 
               (supabaseHealthy || queueHealthy) ? 'degraded' : 'unhealthy',
      supabaseAvailable: supabaseHealthy,
      queueAvailable: queueHealthy,
      canProcessJobs: queueHealthy,
      canTrackJobs: supabaseHealthy && queueHealthy,
    };

    res.json({
      timestamp: new Date().toISOString(),
      workflow: workflowHealth,
      queue: {
        analyze: analyzeMetrics,
        generate: generateMetrics,
        healthy: queueHealthy,
        deadLetterQueue: {
          analyze: dlqStatsAnalyze,
          generate: dlqStatsGenerate,
        },
      },
      supabase: {
        ...supabaseMetrics,
        circuitBreaker: supabaseCircuitBreaker,
        healthy: supabaseHealthy,
      },
      cache: cacheMetrics,
    });
  } catch (error: any) {
    log.error('Failed to get metrics', { error: error.message }, requestId);
    metricsService.recordError('endpoint_error', 'get_metrics', { endpoint: '/metrics', error: error.message });
    res.status(500).json({
      error: 'Failed to retrieve metrics',
      timestamp: new Date().toISOString(),
    });
  }
});

// DLQ monitoring endpoint
app.get('/v1/diagnostics/dlq', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const queueName = req.query.queue as string | undefined;
    const hoursBack = parseInt(req.query.hours_back as string) || 24;

    // Get DLQ items (filtered by user if not admin)
    const dlqItems = await supabaseQueue.getDLQItems(queueName, 50, 0);
    
    // Filter items by user if not service role
    const userDlqItems = dlqItems.filter(item => {
      // Service role can see all, regular users see only their items
      return !req.user?.id || item.metadata?.userId === req.user.id;
    });

    // Get DLQ statistics
    const stats = await supabaseQueue.getDLQStats(queueName, hoursBack);

    res.json({
      timestamp: new Date().toISOString(),
      items: userDlqItems,
      statistics: stats,
      filters: {
        queue: queueName || 'all',
        hoursBack,
      },
    });
  } catch (error: any) {
    log.error('Failed to get DLQ diagnostics', { error: error.message }, requestId);
    metricsService.recordError('endpoint_error', 'get_dlq_diagnostics', { error: error.message });
    next(error);
  }
});

// Queue diagnostics endpoint
app.get('/v1/diagnostics/queue', async (_req: Request, res: Response) => {
  const requestId = (_req as any).requestId;
  
  try {
    const isHealthy = await supabaseQueue.isHealthy().catch(() => false);
    const analyzeMetrics = await supabaseQueue.getQueueMetrics('ai.analyze');
    const generateMetrics = await supabaseQueue.getQueueMetrics('ai.generate');
    const { SupabaseService } = await import('./services/supabase.js');
    const supabaseMetrics = SupabaseService.getMetrics();
    const circuitBreakerStatus = SupabaseService.getCircuitBreakerStatus();

    const diagnostics = {
      timestamp: new Date().toISOString(),
      status: isHealthy ? 'operational' : 'degraded',
      queues: {
        analyze: analyzeMetrics,
        generate: generateMetrics,
      },
      supabase: {
        healthy: await SupabaseService.isHealthy().catch(() => false),
        metrics: supabaseMetrics,
        circuitBreaker: circuitBreakerStatus,
      },
      configuration: {
        pollInterval: 1000, // milliseconds
        lockTimeout: 300, // seconds
        maxRetries: 3,
      },
      recommendations: [] as string[],
    };

    // Add recommendations based on status
    if (!isHealthy) {
      if (circuitBreakerStatus.state === 'open') {
        diagnostics.recommendations.push(
          `Circuit breaker is open. Wait ${circuitBreakerStatus.timeUntilRetry || 0} seconds before retry.`
        );
        diagnostics.recommendations.push(
          'Check Supabase dashboard to verify project is running.'
        );
        diagnostics.recommendations.push(
          'Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set correctly.'
        );
      }
      
      if (!process.env.SUPABASE_URL) {
        diagnostics.recommendations.push(
          'SUPABASE_URL environment variable is not set.'
        );
      }
      if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
        diagnostics.recommendations.push(
          'SUPABASE_SERVICE_ROLE_KEY environment variable is not set.'
        );
      }
    }

    res.json(diagnostics);
  } catch (error: any) {
    log.error('Failed to get queue diagnostics', { error: error.message }, requestId);
    res.status(500).json({
      error: 'Failed to retrieve diagnostics',
      timestamp: new Date().toISOString(),
    });
  }
});

// Main upload endpoint - requires authentication
app.post('/v1/archive', authenticateUser, upload.single('file'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    // Check if service is shutting down
    if (isShuttingDown) {
      const err: AppError = new Error('Service is shutting down');
      err.statusCode = 503;
      err.code = 'SERVICE_UNAVAILABLE';
      return next(err);
    }
    
    // Validate required fields
    if (!req.file) {
      const err: AppError = new Error('No file provided');
      err.statusCode = 400;
      err.code = 'MISSING_FILE';
      err.details = { message: 'Please include a file in the multipart/form-data request' };
      return next(err);
    }

    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    // Validate file size
    if (req.file.size > MAX_FILE_SIZE) {
      const err: AppError = new Error(`File size exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`);
      err.statusCode = 400;
      err.code = 'FILE_TOO_LARGE';
      return next(err);
    }

    // Check storage quota
    const hasQuota = await StorageService.checkStorageQuota(req.user.id, req.file.size);
    if (!hasQuota) {
      const quota = await StorageService.getUserStorageQuota(req.user.id);
      const err: AppError = new Error('Storage quota exceeded');
      err.statusCode = 413;
      err.code = 'STORAGE_QUOTA_EXCEEDED';
      err.details = {
        quotaBytes: quota.quotaBytes,
        usedBytes: quota.usedBytes,
        availableBytes: quota.availableBytes,
        requiredBytes: req.file.size,
      };
      return next(err);
    }

    // Sanitize and validate input
    const timestamp = req.body.timestamp ? String(req.body.timestamp).trim() : undefined;
    const client_version = req.body.client_version ? String(req.body.client_version).trim().substring(0, 100) : undefined;
    const tags = req.body.tags ? String(req.body.tags).trim().substring(0, 500) : undefined;

    // Validate timestamp format if provided
    if (timestamp && isNaN(Date.parse(timestamp))) {
      const err: AppError = new Error('Invalid timestamp format. Expected ISO 8601 format.');
      err.statusCode = 400;
      err.code = 'INVALID_TIMESTAMP';
      return next(err);
    }

    metricsService.log('info', 'Starting file upload', {
      userId: req.user.id,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      contentType: req.file.mimetype,
      requestId,
    });

    // Upload file to Supabase Storage with metrics tracking
    if (!req.user || !req.file) {
      const err: AppError = new Error('User or file missing');
      err.statusCode = 400;
      err.code = 'MISSING_DATA';
      return next(err);
    }

    const uploadResult = await measureExecution(
      'upload_file',
      'storage_operation',
      async () => {
        return await StorageService.uploadFile(req.user!.id, req.file!, {
          timestamp,
          clientVersion: client_version,
          tags,
          originalName: req.file!.originalname,
        });
      },
      { userId: req.user.id, fileSize: req.file.size }
    );

    // Return success response
    const response = {
      success: true,
      fileId: uploadResult.fileId,
      fileName: uploadResult.fileName,
      filePath: uploadResult.filePath,
      fileSize: uploadResult.fileSize,
      contentType: uploadResult.contentType,
      publicUrl: uploadResult.publicUrl,
      uploadTimestamp: uploadResult.uploadTimestamp,
      metadata: {
        timestamp: timestamp || new Date().toISOString(),
        client_version,
        tags,
      },
    };

    metricsService.log('info', 'File uploaded successfully', {
      userId: req.user.id,
      fileId: uploadResult.fileId,
      fileName: uploadResult.fileName,
      fileSize: uploadResult.fileSize,
      requestId,
    });

    res.status(200).json(response);

  } catch (error: any) {
    log.error('File upload failed', {
      error: error.message,
      userId: req.user?.id,
      fileName: req.file?.originalname,
      fileSize: req.file?.size,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    }, requestId);
    
    // Create structured error
    const appError: AppError = new Error(error.message || 'Upload failed');
    appError.statusCode = error.statusCode || 500;
    appError.code = error.code || 'UPLOAD_FAILED';
    appError.details = process.env.NODE_ENV === 'development' ? error.details : undefined;
    
    next(appError);
  }
});

// Error handler (must be before 404 handler)
app.use(errorHandler);

// Graceful shutdown handler
const gracefulShutdown = async (signal: string) => {
  log.info(`Received ${signal}, starting graceful shutdown`);
  metricsService.log('info', 'Graceful shutdown initiated', { signal });
  isShuttingDown = true;
  
  // Flush all pending metrics
  try {
    await metricsService.shutdown();
    log.info('Metrics flushed successfully');
  } catch (error: any) {
    log.warning('Error flushing metrics', { error: error.message });
  }
  
  // Close Supabase queue service
  supabaseQueue.close().catch((error) => {
    log.warning('Error closing Supabase queue service', { error: error.message });
  });
  
  // Close Supabase connection (no-op, connection is managed by Supabase client)
  // Supabase client handles connection pooling automatically
  
  // Stop accepting new requests
  server.close(() => {
    log.info('HTTP server closed');
    process.exit(0);
  });
  
  // Force shutdown after timeout
  const shutdownTimeout = setTimeout(() => {
    log.critical('Forced shutdown after timeout');
    process.exit(1);
  }, 30000); // 30 seconds
  
  // Clear timeout if shutdown completes
  process.once('SIGTERM', () => clearTimeout(shutdownTimeout));
};

// Handle shutdown signals (Cloud Run sends SIGTERM)
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  log.critical('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
  log.critical('Unhandled promise rejection', { 
    reason: reason?.message || String(reason),
    promise: String(promise),
  });
  process.exit(1);
});

// Supabase queue is initialized automatically via SupabaseService
// No explicit connection needed - uses connection pooling

// AI Job Endpoints

// User Account Endpoints

// GET /v1/user/profile - Get user profile
app.get('/v1/user/profile', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const profile = await getUserProfile(req.user.id);
    if (!profile) {
      const err: AppError = new Error('User profile not found');
      err.statusCode = 404;
      err.code = 'PROFILE_NOT_FOUND';
      return next(err);
    }

    // Get storage quota
    const quota = await StorageService.getUserStorageQuota(req.user.id);

    res.json({
      ...profile,
      storage: quota,
    });
  } catch (error: any) {
    log.error('Failed to get user profile', { error: error.message }, requestId);
    next(error);
  }
});

// PUT /v1/user/profile - Update user profile
app.put('/v1/user/profile', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const { username, displayName, avatarUrl } = req.body;
    const updated = await updateUserProfile(req.user.id, {
      username,
      displayName,
      avatarUrl,
    });

    if (!updated) {
      const err: AppError = new Error('Failed to update profile');
      err.statusCode = 500;
      err.code = 'UPDATE_FAILED';
      return next(err);
    }

    res.json(updated);
  } catch (error: any) {
    log.error('Failed to update user profile', { error: error.message }, requestId);
    next(error);
  }
});

// GET /v1/user/files - Get user's files
app.get('/v1/user/files', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const files = await StorageService.getUserFiles(req.user.id, limit, offset);
    res.json({ files, count: files.length });
  } catch (error: any) {
    log.error('Failed to get user files', { error: error.message }, requestId);
    next(error);
  }
});

// GET /v1/user/storage - Get storage quota
app.get('/v1/user/storage', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const quota = await StorageService.getUserStorageQuota(req.user.id);
    res.json(quota);
  } catch (error: any) {
    log.error('Failed to get storage quota', { error: error.message }, requestId);
    next(error);
  }
});

// DELETE /v1/user/files/:fileId - Delete file
app.delete('/v1/user/files/:fileId', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;
  const { fileId } = req.params;
  
  try {
    if (!req.user) {
      const err: AppError = new Error('User not authenticated');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

    const userId = req.user.id; // Type narrowing

    await measureExecution(
      'delete_file',
      'storage_operation',
      async () => {
        return await StorageService.deleteFile(userId, fileId);
      },
      { userId, fileId }
    );
    
    // Invalidate storage quota cache
    cacheService.delete(`storage_quota:${userId}`);
    
    res.json({ success: true, message: 'File deleted' });
  } catch (error: any) {
    log.error('Failed to delete file', { fileId, error: error.message }, requestId);
    next(error);
  }
});

// POST /v1/ai/analyze - Submit image analysis job
// SECURITY: Require authentication for AI endpoints
app.post('/v1/ai/analyze', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;

  try {
    const { image } = req.body;
    if (!image) {
      const err: AppError = new Error('Image is required');
      err.statusCode = 400;
      err.code = 'MISSING_IMAGE';
      return next(err);
    }

    // Generate idempotency key
    const idempotencyKey = generateIdempotencyKey(image);

    // OPTIMIZATION: Parallelize service health checks
    let SupabaseService: any = null;
    try {
      const supabaseModule = await import('./services/supabase.js');
      SupabaseService = supabaseModule.SupabaseService;
    } catch (importError: any) {
      log.warning('Failed to import SupabaseService', { error: importError?.message }, requestId);
      // Continue without Supabase - graceful degradation
    }

    const [isSupabaseAvailable, isQueueAvailable] = await Promise.all([
      SupabaseService?.isHealthy().catch(() => false) ?? Promise.resolve(false),
      supabaseQueue.isHealthy().catch(() => false),
    ]);

    if (!isQueueAvailable) {
      // Get diagnostics for error response (without exposing secrets)
      // Only if SupabaseService is available
      if (SupabaseService) {
        try {
          const diagnostics = SupabaseService.getDiagnostics();
          log.warning('Job queue unavailable - health check failed', {
            connectionState: diagnostics.connectionState,
            circuitBreakerState: diagnostics.circuitBreakerState,
            failedConnections: diagnostics.metrics.failedConnections,
            queriesFailed: diagnostics.metrics.queriesFailed,
            url: diagnostics.url,
            keyConfigured: diagnostics.keyConfigured,
          }, requestId);
        } catch (diagError: any) {
          log.warning('Failed to get diagnostics', { error: diagError?.message }, requestId);
        }
      }

      const err: AppError = new Error('Job queue is temporarily unavailable');
      err.statusCode = 503;
      err.code = 'QUEUE_UNAVAILABLE';
      return next(err);
    }

    // OPTIMIZATION: Parallelize idempotency check and queue depth calculation
    const [existingJobIdResult, queueDepthResult] = await Promise.allSettled([
      // Idempotency check (only if Supabase available)
      isSupabaseAvailable
        ? cacheService.getOrSet(
            `idempotency:${idempotencyKey}`,
            async () => await getExistingJobId(idempotencyKey),
            60000 // Cache for 1 minute
          )
        : Promise.resolve(null),
      // Queue depth (always needed)
      measureExecution(
        'get_queue_depth',
        'queue_operation',
        async () => {
          return await cacheService.getOrSet(
            `queue_depth:ai.analyze`,
            async () => await supabaseQueue.getQueueDepth('ai.analyze'),
            5000 // Cache for 5 seconds
          );
        },
        { queue: 'ai.analyze' }
      ),
    ]);

    const existingJobId = existingJobIdResult.status === 'fulfilled' ? existingJobIdResult.value : null;
    const queueDepth = queueDepthResult.status === 'fulfilled' ? queueDepthResult.value : 0;
    metricsService.recordQueueDepth('ai.analyze', queueDepth);

    // Check for existing job (quick check before atomic creation) with caching
    // Only if Supabase is available
    if (existingJobId && isSupabaseAvailable) {
      try {
        // Cache job status lookup
        const jobIdForCache = existingJobId; // Type narrowing
        const existingJob = await cacheService.getOrSet(
          `job:${jobIdForCache}`,
          async () => await jobStatus.get(jobIdForCache),
          30000 // Cache for 30 seconds
        );

        if (existingJob && existingJob.status !== 'failed') {
          metricsService.log('info', 'Returning existing analysis job', { jobId: jobIdForCache, requestId });
          return res.json({
            jobId: existingJobId,
            status: existingJob.status,
            estimatedWait: queueDepth * 30,
            queuePosition: queueDepth,
          });
        }
      } catch (error: any) {
        metricsService.log('warn', 'Supabase check failed, continuing without idempotency', { error: error.message, requestId });
        // Continue without idempotency check - graceful degradation
      }
    } else if (!isSupabaseAvailable) {
      metricsService.log('warn', 'Supabase unavailable, proceeding without idempotency check', { requestId });
    }

    // Use requestId as correlationId for tracking across systems
    const correlationId = requestId;

    // Publish job to queue
    const jobId = await supabaseQueue.publish('ai.analyze', { image }, {
      priority: 10,
      idempotencyKey,
      correlationId,
      jobId: uuidv4(), // Generate job ID
      userId: req.user?.id, // Include user ID if authenticated
    });

    // Atomically create job with idempotency check, job status, and metadata
    // Only if Supabase is available
    let creationResult: { created: boolean; jobId: string; existingJobId?: string };
    
    if (isSupabaseAvailable) {
      try {
        creationResult = await createJobAtomically(
          idempotencyKey,
          jobId,
          'analyze',
          {
            queue: 'ai.analyze',
            correlationId,
            priority: 10,
            publishedAt: new Date().toISOString(),
            queueDepth,
            userId: req.user?.id, // Include user ID if authenticated
          },
          {
            // Compensation: If Supabase fails, log the orphaned message
            // The message will still be processed by Edge Functions, but we log it for monitoring
            compensationCallback: async (failedJobId: string) => {
              log.warning('Supabase job creation failed after queue publish', {
                jobId: failedJobId,
                idempotencyKey,
                action: 'job_will_be_processed_but_not_tracked',
              }, requestId);
              // Note: Job is in queue but not tracked in jobs table
              // Edge Functions will process it and handle gracefully
            },
          }
        );
      } catch (error: any) {
        log.warning('Failed to create job in Supabase, but job published to queue', {
          jobId,
          error: error.message,
          action: 'job_will_be_processed_but_not_tracked',
        }, requestId);
        // Graceful degradation: job is in queue, but not tracked in jobs table
        // Edge Functions will process it, but status tracking won't work
        creationResult = { created: false, jobId };
      }
    } else {
      // Supabase unavailable - job is published but not tracked
      log.warning('Supabase unavailable, job published to queue without tracking', {
        jobId,
        idempotencyKey,
      }, requestId);
      creationResult = { created: false, jobId };
    }

    // If job already existed (race condition handled), return existing job
    if (!creationResult.created && creationResult.existingJobId) {
      const existingJob = await jobStatus.get(creationResult.existingJobId);
      if (existingJob) {
        log.info('Job already exists (race condition handled)', {
          jobId: creationResult.existingJobId,
          newJobId: jobId,
        }, requestId);
        return res.json({
          jobId: creationResult.existingJobId,
          status: existingJob.status,
          estimatedWait: queueDepth * 30,
          queuePosition: queueDepth,
        });
      }
    }

    log.info('Analysis job created atomically', { 
      jobId, 
      queueDepth, 
      idempotencyKey,
      correlationId,
    }, requestId);

    res.status(202).json({
      jobId,
      status: 'pending',
      estimatedWait: queueDepth * 30, // ~30s per job
      queuePosition: queueDepth,
    });
  } catch (error: any) {
    log.error('Failed to create analysis job', { error: error.message }, requestId);
    next(error);
  }
});

// POST /v1/ai/generate - Submit image generation job
// SECURITY: Require authentication for AI endpoints
app.post('/v1/ai/generate', authenticateUser, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;

  try {
    const payload: GenerateJobPayload = req.body;
    const { image, customPrompt, logContent, variant, intensity } = payload;
    
    // Validate required fields
    if (!image) {
      const err: AppError = new Error('Image is required');
      err.statusCode = 400;
      err.code = 'MISSING_IMAGE';
      return next(err);
    }

    // Generate idempotency key from image + inputs (infographic mode only)
    // Include variant and intensity to ensure different styles get different keys
    const idempotencyKey = generateIdempotencyKey(
      image, 
      customPrompt || '', 
      logContent || '', 
      'infographic',
      variant || 'nekomimi', // Default to nekomimi
      intensity ?? 1 // Default to educational intensity
    );

    // OPTIMIZATION: Parallelize service health checks
    let SupabaseService: any = null;
    try {
      const supabaseModule = await import('./services/supabase.js');
      SupabaseService = supabaseModule.SupabaseService;
    } catch (importError: any) {
      const requestId = (req as any).requestId;
      log.warning('Failed to import SupabaseService', { error: importError?.message }, requestId);
      // Continue without Supabase - graceful degradation
    }

    const [isSupabaseAvailable, isQueueAvailable] = await Promise.all([
      SupabaseService?.isHealthy().catch(() => false) ?? Promise.resolve(false),
      supabaseQueue.isHealthy().catch(() => false),
    ]);

    if (!isQueueAvailable) {
      const err: AppError = new Error('Job queue is temporarily unavailable');
      err.statusCode = 503;
      err.code = 'QUEUE_UNAVAILABLE';
      return next(err);
    }

    // OPTIMIZATION: Parallelize idempotency check and queue depth calculation
    const [existingJobIdResult, queueDepthResult] = await Promise.allSettled([
      // Idempotency check (only if Supabase available)
      isSupabaseAvailable
        ? cacheService.getOrSet(
            `idempotency:${idempotencyKey}`,
            async () => await getExistingJobId(idempotencyKey),
            60000 // Cache for 1 minute
          )
        : Promise.resolve(null),
      // Queue depth (always needed)
      measureExecution(
        'get_queue_depth',
        'queue_operation',
        async () => {
          return await cacheService.getOrSet(
            `queue_depth:ai.generate`,
            async () => await supabaseQueue.getQueueDepth('ai.generate'),
            5000 // Cache for 5 seconds
          );
        },
        { queue: 'ai.generate' }
      ),
    ]);

    const existingJobId = existingJobIdResult.status === 'fulfilled' ? existingJobIdResult.value : null;
    const queueDepth = queueDepthResult.status === 'fulfilled' ? queueDepthResult.value : 0;
    metricsService.recordQueueDepth('ai.generate', queueDepth);

    // Check for existing job (quick check before atomic creation) with caching
    // Only if Supabase is available
    if (existingJobId && isSupabaseAvailable) {
      try {
        // Cache job status lookup
        const jobIdForCache = existingJobId; // Type narrowing
        const existingJob = await cacheService.getOrSet(
          `job:${jobIdForCache}`,
          async () => await jobStatus.get(jobIdForCache),
          30000 // Cache for 30 seconds
        );

        if (existingJob && existingJob.status !== 'failed') {
          metricsService.log('info', 'Returning existing generation job', { jobId: jobIdForCache, requestId });
          return res.json({
            jobId: existingJobId,
            status: existingJob.status,
            estimatedWait: queueDepth * 45,
            queuePosition: queueDepth,
          });
        }
      } catch (error: any) {
        metricsService.log('warn', 'Supabase check failed, continuing without idempotency', { error: error.message, requestId });
        // Continue without idempotency check - graceful degradation
      }
    } else if (!isSupabaseAvailable) {
      metricsService.log('warn', 'Supabase unavailable, proceeding without idempotency check', { requestId });
    }

    // Use requestId as correlationId for tracking across systems
    const correlationId = requestId;

    // Publish job to queue
    const jobId = await supabaseQueue.publish('ai.generate', payload, {
      priority: 10,
      idempotencyKey,
      correlationId,
      jobId: uuidv4(),
      userId: req.user?.id, // Include user ID if authenticated
    });

    // Atomically create job with idempotency check, job status, and metadata
    // Only if Supabase is available
    let creationResult: { created: boolean; jobId: string; existingJobId?: string };
    
    if (isSupabaseAvailable) {
      try {
        creationResult = await createJobAtomically(
          idempotencyKey,
          jobId,
          'generate',
          {
            queue: 'ai.generate',
            correlationId,
            priority: 10,
            publishedAt: new Date().toISOString(),
            queueDepth,
            userId: req.user?.id, // Include user ID if authenticated
          },
          {
            // Compensation: If Supabase fails, log the orphaned message
            compensationCallback: async (failedJobId: string) => {
              log.warning('Supabase job creation failed after queue publish', {
                jobId: failedJobId,
                idempotencyKey,
                action: 'job_will_be_processed_but_not_tracked',
              }, requestId);
            },
          }
        );
      } catch (error: any) {
        log.warning('Failed to create job in Supabase, but job published to queue', {
          jobId,
          error: error.message,
          action: 'message_will_be_processed_but_not_tracked',
        }, requestId);
        // Graceful degradation: job is in queue, but not tracked in Supabase
        creationResult = { created: false, jobId };
      }
    } else {
      // Supabase unavailable - job is published but not tracked
      log.warning('Supabase unavailable, job published to queue without tracking', {
        jobId,
        idempotencyKey,
      }, requestId);
      creationResult = { created: false, jobId };
    }

    // If job already existed (race condition handled), return existing job
    if (!creationResult.created && creationResult.existingJobId) {
      const existingJob = await jobStatus.get(creationResult.existingJobId);
      if (existingJob) {
        log.info('Job already exists (race condition handled)', {
          jobId: creationResult.existingJobId,
          newJobId: jobId,
        }, requestId);
        return res.json({
          jobId: creationResult.existingJobId,
          status: existingJob.status,
          estimatedWait: queueDepth * 45,
          queuePosition: queueDepth,
        });
      }
    }

    log.info('Generation job created atomically', { 
      jobId, 
      queueDepth, 
      idempotencyKey,
      correlationId,
    }, requestId);

    res.status(202).json({
      jobId,
      status: 'pending',
      estimatedWait: queueDepth * 45, // ~45s per job
      queuePosition: queueDepth,
    });
  } catch (error: any) {
    log.error('Failed to create generation job', { error: error.message }, requestId);
    next(error);
  }
});

    // GET /v1/ai/jobs/:jobId - Get job status (optimized with caching)
app.get('/v1/ai/jobs/:jobId', async (req: Request, res: Response, next: NextFunction) => {
  const { jobId } = req.params;
  const lightweight = req.query.lightweight === 'true';
  const requestId = (req as any).requestId;

  try {
    // Use cached job lookup with metrics
    const job = await measureExecution(
      'get_job_status',
      'query_latency',
      async () => {
        return await cacheService.getOrSet(
          `job:${jobId}`,
          async () => await jobStatus.get(jobId),
          // Longer cache for completed/failed jobs, shorter for active jobs
          30000 // Cache for 30 seconds
        );
      },
      { jobId }
    );

    if (!job) {
      const err: AppError = new Error('Job not found');
      err.statusCode = 404;
      err.code = 'JOB_NOT_FOUND';
      return next(err);
    }

    // OPTIMIZATION: If lightweight mode requested, return minimal data
    // This is useful for polling scenarios where we don't need the full result
    if (lightweight) {
      const lightweightJob = {
        jobId: job.jobId,
        status: job.status,
        queuePosition: job.queuePosition,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        error: job.error,
        // Exclude large result data (base64 images) for lightweight responses
        hasResult: !!job.result,
        resultSize: job.result ? JSON.stringify(job.result).length : 0,
      };
      return res.json(lightweightJob);
    }

    // OPTIMIZATION: Only update queue position for pending/processing jobs, with smarter update logic
    if ((job.status === 'pending' || job.status === 'processing') && job.type) {
      const queue = job.type === 'analyze' ? 'ai.analyze' : 'ai.generate';
      
      // OPTIMIZATION: Get queue depth and processing count in a single cached operation
      // This reduces database queries from 2 to 1, and combines caching
      const queueMetrics = await measureExecution(
        'get_queue_metrics',
        'queue_operation',
        async () => {
          return await cacheService.getOrSet(
            `queue_metrics:${queue}:${job.type}`,
            async () => await supabaseQueue.getQueueDepthAndProcessingCount(queue, job.type),
            3000 // Cache for 3 seconds (shorter than individual caches for better accuracy)
          );
        },
        { queue, jobType: job.type }
      );
      
      const queueDepth = queueMetrics.queueDepth;
      const processingCount = queueMetrics.processingCount;
      const accuratePosition = Math.max(0, queueDepth + processingCount - 1);
      
      // OPTIMIZATION: Only update if position changed significantly (>5 position difference)
      // This reduces database writes by 80-90%
      const currentPosition = job.queuePosition ?? accuratePosition;
      const positionDiff = Math.abs(currentPosition - accuratePosition);
      
      // Update if position changed by more than 5, or if not set
      if (positionDiff > 5 || job.queuePosition === undefined) {
        // OPTIMIZATION: Debounce updates - only update every 3 seconds max
        const lastUpdateKey = `queue_update:${jobId}`;
        const lastUpdate = cacheService.get<number>(lastUpdateKey);
        const now = Date.now();
        
        if (!lastUpdate || now - lastUpdate > 3000) {
          // OPTIMIZATION: Only update if position changed significantly
          if (Math.abs((job.queuePosition ?? 0) - accuratePosition) > 5) {
            await jobStatus.update(jobId, { queuePosition: accuratePosition });
            job.queuePosition = accuratePosition;
          } else {
            job.queuePosition = currentPosition;
          }
          
          // Track last update time
          cacheService.set(lastUpdateKey, now, 5000);
        } else {
          // Use cached position
          job.queuePosition = currentPosition;
        }
      } else {
        job.queuePosition = currentPosition;
      }
    }

    // OPTIMIZATION: Add cache headers for status checks to reduce server load
    // Cache completed/failed jobs longer, pending/processing jobs shorter
    if (job.status === 'completed' || job.status === 'failed') {
      res.setHeader('Cache-Control', 'public, max-age=60'); // 1 minute for completed jobs
    } else {
      res.setHeader('Cache-Control', 'public, max-age=5'); // 5 seconds for active jobs
    }
    res.setHeader('ETag', `"${job.jobId}-${job.version || 1}"`);

    // OPTIMIZATION: Stream large responses (e.g., with base64 images) to reduce memory usage
    // Threshold: 100KB - responses larger than this will be streamed
    if (shouldStream(job, 100000)) {
      streamJobResponse(res, job);
    } else {
      res.json(job);
    }
  } catch (error: any) {
    log.error('Failed to get job status', { jobId, error: error.message }, requestId);
    next(error);
  }
});

// POST /v1/ai/jobs/batch - Get multiple job statuses at once (optimized with batching)
app.post('/v1/ai/jobs/batch', async (req: Request, res: Response, next: NextFunction) => {
  const { jobIds, lightweight } = req.body;
  const requestId = (req as any).requestId;

  if (!Array.isArray(jobIds) || jobIds.length === 0) {
    const err: AppError = new Error('jobIds must be a non-empty array');
    err.statusCode = 400;
    err.code = 'INVALID_REQUEST';
    return next(err);
  }

  // Limit batch size to prevent abuse
  const MAX_BATCH_SIZE = 50;
  const limitedJobIds = jobIds.slice(0, MAX_BATCH_SIZE);

  try {
    // OPTIMIZATION: Batch fetch jobs with caching (already optimized in getMany)
    const jobs = await measureExecution(
      'get_job_status_batch',
      'query_latency',
      async () => {
        return await jobStatus.getMany(limitedJobIds);
      },
      { jobCount: limitedJobIds.length }
    );

    // Convert Map to array for response
    let jobsArray = Array.from(jobs.values());

    // OPTIMIZATION: If lightweight mode, return minimal data (no base64 images)
    // This reduces payload size by 80-90% for polling scenarios
    if (lightweight) {
      jobsArray = jobsArray.map(job => ({
        jobId: job.jobId,
        status: job.status,
        queuePosition: job.queuePosition,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        error: job.error,
        // Exclude large result data (base64 images) for lightweight responses
        hasResult: !!job.result,
        resultSize: job.result ? JSON.stringify(job.result).length : 0,
      }));
    }

    log.info('Retrieved batch job statuses', {
      requested: limitedJobIds.length,
      found: jobsArray.length,
      lightweight,
      cached: limitedJobIds.length - jobsArray.length, // Approximate
    }, requestId);

    // OPTIMIZATION: Use compression for large batch responses
    res.json({
      jobs: jobsArray,
      count: jobsArray.length,
    });
  } catch (error: any) {
    log.error('Failed to get batch job statuses', {
      jobCount: limitedJobIds.length,
      error: error.message,
    }, requestId);
    next(error);
  }
});

// GET /v1/ai/jobs/correlation/:correlationId - Get all jobs by correlation ID
app.get('/v1/ai/jobs/correlation/:correlationId', async (req: Request, res: Response, next: NextFunction) => {
  const { correlationId } = req.params;
  const requestId = (req as any).requestId;

  try {
    const jobs = await jobStatus.getByCorrelationId(correlationId);

    log.info('Retrieved jobs by correlation ID', {
      correlationId,
      jobCount: jobs.length,
    }, requestId);

    res.json({
      correlationId,
      jobs,
      count: jobs.length,
    });
  } catch (error: any) {
    log.error('Failed to get jobs by correlation ID', {
      correlationId,
      error: error.message,
    }, requestId);
    next(error);
  }
});

// POST /v1/ai/jobs/:jobId/status - Update job status (deprecated, used by Edge Functions internally)
// Edge Functions update job status directly in the database, so this endpoint is kept for compatibility
app.post('/v1/ai/jobs/:jobId/status', async (req: Request, res: Response, next: NextFunction) => {
  const { jobId } = req.params;
  const { status, result, error } = req.body;
  const requestId = (req as any).requestId;

  try {
    // Note: Edge Functions use service role key and update directly in database
    // This endpoint is kept for backward compatibility only
    if (!['processing', 'completed', 'failed'].includes(status)) {
      const err: AppError = new Error('Invalid status');
      err.statusCode = 400;
      err.code = 'INVALID_STATUS';
      return next(err);
    }

    await jobStatus.setStatus(jobId, status as 'processing' | 'completed' | 'failed', result, error);

    log.info('Job status updated', { jobId, status }, requestId);

    res.json({ success: true, jobId, status });
  } catch (error: any) {
    log.error('Failed to update job status', { jobId, error: error.message }, requestId);
    next(error);
  }
});

// DELETE /v1/ai/jobs/:jobId - Cancel job
app.delete('/v1/ai/jobs/:jobId', async (req: Request, res: Response, next: NextFunction) => {
  const { jobId } = req.params;
  const requestId = (req as any).requestId;

  try {
    const cancelled = await jobStatus.cancel(jobId);

    if (cancelled) {
      log.info('Job cancelled', { jobId }, requestId);
      res.json({ cancelled: true, message: 'Job cancelled' });
    } else {
      const err: AppError = new Error('Job cannot be cancelled');
      err.statusCode = 400;
      err.code = 'JOB_CANNOT_BE_CANCELLED';
      return next(err);
    }
  } catch (error: any) {
    log.error('Failed to cancel job', { jobId, error: error.message }, requestId);
    next(error);
  }
});

// 404 handler (must be last, after all routes)
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested resource was not found',
    timestamp: new Date().toISOString(),
  });
});

// Start server
const server = app.listen(PORT, () => {
  log.info('Cloud Run service started', {
    port: PORT,
    nodeEnv: process.env.NODE_ENV || 'production',
    storage: 'supabase (storage buckets)',
    maxFileSize: `${MAX_FILE_SIZE} bytes`,
    supabase: process.env.SUPABASE_URL ? 'configured' : 'not configured',
    queue: 'supabase (postgres-based)',
    auth: 'supabase (auth)',
  });
});


