/**
 * Cloud Run Service for uploading files to Backblaze B2
 * 
 * This service accepts multipart/form-data uploads and securely
 * handles the Backblaze B2 API interactions on the server side.
 * 
 * Implements industry best practices for Cloud Run:
 * - Structured logging with severity levels
 * - Graceful shutdown handling
 * - Security headers
 * - Request ID tracking
 * - Separate health check endpoints
 * - Comprehensive error handling
 */

import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import B2 from 'backblaze-b2';
import { v4 as uuidv4 } from 'uuid';
import { rabbitMQ } from './services/rabbitmq.js';
import { jobStatus } from './services/jobStatus.js';
import {
  generateIdempotencyKey,
  getExistingJobId,
  createJobAtomically,
} from './services/idempotency.js';
import { GenerateJobPayload, ModeType } from './types/prompts.js';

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
  const requestId = (req as any).requestId;
  const statusCode = err.statusCode || 500;
  const severity = statusCode >= 500 ? 'ERROR' : 'WARNING';
  
  log[severity.toLowerCase() as keyof typeof log]('Request error', {
    error: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    statusCode,
    code: err.code,
  }, requestId);
  
  res.status(statusCode).json({
    error: err.message || 'Internal server error',
    code: err.code || 'INTERNAL_ERROR',
    requestId,
    timestamp: new Date().toISOString(),
    ...(process.env.NODE_ENV === 'development' && { details: err.details }),
  });
};

const app = express();
const PORT = process.env.PORT || 8080;

// Trust proxy (Cloud Run sits behind a load balancer)
app.set('trust proxy', true);

// Request ID middleware (must be first)
app.use(requestIdMiddleware);

// Security headers
app.use(securityHeadersMiddleware);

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

// Initialize Backblaze B2 client
interface B2Config {
  applicationKeyId: string;
  applicationKey: string;
  apiUrl?: string;
}

const b2Config: B2Config = {
  applicationKeyId: process.env.B2_KEY_ID!,
  applicationKey: process.env.B2_APP_KEY!,
};

// Add optional endpoint configuration if provided
if (process.env.B2_ENDPOINT) {
  b2Config.apiUrl = process.env.B2_ENDPOINT;
}

const b2 = new B2(b2Config);

// B2 bucket configuration
const B2_BUCKET = process.env.B2_BUCKET || 'meowacc-archive';
const B2_BUCKET_ID = process.env.B2_BUCKET_ID!;
const B2_PUBLIC_URL = process.env.B2_PUBLIC_URL;

// Service health state
let isShuttingDown = false;
let isReady = false;

// Validate required environment variables
const requiredEnvVars = ['B2_KEY_ID', 'B2_APP_KEY', 'B2_BUCKET_ID'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
  log.critical('Missing required environment variables', { missingVars });
  process.exit(1);
}

// Initialize B2 connection on startup
(async () => {
  try {
    await b2.authorize();
    isReady = true;
    log.info('B2 client initialized successfully', { bucket: B2_BUCKET });
  } catch (error: any) {
    log.critical('Failed to initialize B2 client', { error: error.message });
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

  // Check B2 connection
  try {
    await b2.authorize();
    checks.b2 = 'ok';
  } catch (error: any) {
    checks.b2 = 'failed';
    allHealthy = false;
  }

  // Check RabbitMQ connection
  try {
    const isRabbitMQHealthy = await rabbitMQ.isConnectionHealthy();
    checks.rabbitmq = isRabbitMQHealthy ? 'ok' : 'failed';
    if (!isRabbitMQHealthy) allHealthy = false;
  } catch (error: any) {
    checks.rabbitmq = 'failed';
    allHealthy = false;
  }

  // Check Redis connection
  try {
    const { RedisService } = await import('./services/idempotency.js');
    const isRedisHealthy = await RedisService.isHealthy();
    checks.redis = isRedisHealthy ? 'ok' : 'failed';
    if (!isRedisHealthy) allHealthy = false;
  } catch (error: any) {
    checks.redis = 'failed';
    allHealthy = false;
  }

  // Additional check: Ensure both Redis and RabbitMQ are available for job operations
  // This helps catch scenarios where one is up but the other is down
  if (checks.redis === 'ok' && checks.rabbitmq === 'ok') {
    checks.workflow = 'ok';
  } else if (checks.redis === 'failed' || checks.rabbitmq === 'failed') {
    checks.workflow = 'degraded';
    // Don't fail readiness if only one is down - allow graceful degradation
    // But mark workflow as degraded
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
    const rabbitMQMetrics = rabbitMQ.getComprehensiveMetrics();
    const queueMetrics = await rabbitMQ.getQueueMetrics();
    
    // Get Redis metrics
    const { RedisService } = await import('./services/idempotency.js');
    const redisMetrics = RedisService.getMetrics();
    const redisConnectionInfo = await RedisService.getConnectionInfo().catch(() => null);

    // Check health status
    const [redisHealthy, rabbitMQHealthy] = await Promise.all([
      RedisService.isHealthy().catch(() => false),
      rabbitMQ.isConnectionHealthy().catch(() => false),
    ]);

    // Calculate workflow health
    const workflowHealth = {
      status: redisHealthy && rabbitMQHealthy ? 'healthy' : 
               (redisHealthy || rabbitMQHealthy) ? 'degraded' : 'unhealthy',
      redisAvailable: redisHealthy,
      rabbitMQAvailable: rabbitMQHealthy,
      canProcessJobs: rabbitMQHealthy, // Jobs can be processed even if Redis is down
      canTrackJobs: redisHealthy && rabbitMQHealthy, // Full tracking requires both
    };

    res.json({
      timestamp: new Date().toISOString(),
      workflow: workflowHealth,
      rabbitmq: {
        ...rabbitMQMetrics,
        queues: queueMetrics,
        healthy: rabbitMQHealthy,
      },
      redis: {
        ...redisMetrics,
        connection: redisConnectionInfo,
        healthy: redisHealthy,
      },
    });
  } catch (error: any) {
    log.error('Failed to get metrics', { error: error.message }, requestId);
    res.status(500).json({
      error: 'Failed to retrieve metrics',
      timestamp: new Date().toISOString(),
    });
  }
});

// Main upload endpoint
app.post('/v1/archive', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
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

    // Validate file size
    if (req.file.size > MAX_FILE_SIZE) {
      const err: AppError = new Error(`File size exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`);
      err.statusCode = 400;
      err.code = 'FILE_TOO_LARGE';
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

    log.info('Starting file upload', {
      fileName: req.file.originalname,
      fileSize: req.file.size,
      contentType: req.file.mimetype,
    }, requestId);

    // Authenticate with B2
    await b2.authorize();

    // Get upload URL for the bucket
    const uploadUrlResponse = await b2.getUploadUrl({
      bucketId: B2_BUCKET_ID,
    });

    const uploadUrl = uploadUrlResponse.data.uploadUrl;
    const uploadAuthToken = uploadUrlResponse.data.authorizationToken;

    // Generate a unique file name with sanitization
    const originalFileName = req.file.originalname || `meowacc-${Date.now()}.png`;
    // Sanitize filename - remove path components and dangerous characters
    const sanitizedOriginalName = originalFileName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.\./g, '')
      .substring(0, 255);
    const fileExtension = sanitizedOriginalName.split('.').pop()?.toLowerCase() || 'png';
    const datePrefix = new Date().toISOString().split('T')[0];
    const uniqueFileName = `archive/${datePrefix}/${uuidv4()}.${fileExtension}`;

    // Prepare file info/metadata
    const fileInfo: Record<string, string> = {
      originalName: sanitizedOriginalName,
      timestamp: timestamp || new Date().toISOString(),
      clientVersion: client_version || 'unknown',
      tags: tags || 'meowacc',
      contentType: req.file.mimetype || 'image/png',
      requestId,
    };

    // Upload file to B2
    const uploadStartTime = Date.now();
    const uploadResponse = await b2.uploadFile({
      uploadUrl: uploadUrl,
      uploadAuthToken: uploadAuthToken,
      fileName: uniqueFileName,
      data: req.file.buffer,
      mime: req.file.mimetype || 'image/png',
      info: fileInfo,
      contentLength: req.file.size,
    });
    const uploadDuration = Date.now() - uploadStartTime;

    // Build public URL if configured
    const publicUrl = B2_PUBLIC_URL 
      ? `${B2_PUBLIC_URL.replace(/\/$/, '')}/${uniqueFileName}`
      : undefined;

    // Return success response
    const response = {
      success: true,
      fileId: uploadResponse.data.fileId,
      fileName: uniqueFileName,
      fileSize: uploadResponse.data.contentLength,
      contentType: uploadResponse.data.contentType,
      uploadTimestamp: new Date().toISOString(),
      metadata: {
        timestamp: timestamp || new Date().toISOString(),
        client_version,
        tags,
      },
      ...(publicUrl && { publicUrl }),
    };

    log.info('File uploaded successfully', {
      fileId: uploadResponse.data.fileId,
      fileName: uniqueFileName,
      fileSize: uploadResponse.data.contentLength,
      uploadDuration: `${uploadDuration}ms`,
    }, requestId);

    res.status(200).json(response);

  } catch (error: any) {
    log.error('File upload failed', {
      error: error.message,
      fileName: req.file?.originalname,
      fileSize: req.file?.size,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    }, requestId);
    
    // Create structured error
    const appError: AppError = new Error(error.response?.data?.message || error.message || 'Upload failed');
    appError.statusCode = error.response?.status || 500;
    appError.code = error.response?.status === 400 ? 'BAD_REQUEST' : 
                    error.response?.status === 401 ? 'UNAUTHORIZED' :
                    error.response?.status === 403 ? 'FORBIDDEN' : 'UPLOAD_FAILED';
    appError.details = process.env.NODE_ENV === 'development' ? error.response?.data : undefined;
    
    next(appError);
  }
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested resource was not found',
    timestamp: new Date().toISOString(),
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Graceful shutdown handler
const gracefulShutdown = (signal: string) => {
  log.info(`Received ${signal}, starting graceful shutdown`);
  isShuttingDown = true;
  
  // Close RabbitMQ connection
  rabbitMQ.close().catch((error) => {
    log.warning('Error closing RabbitMQ connection', { error: error.message });
  });
  
  // Close Redis connection
  import('./services/idempotency.js').then(({ disconnectRedis }) => {
    disconnectRedis().catch((error) => {
      log.warning('Error closing Redis connection', { error: error.message });
    });
  });
  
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

// Initialize RabbitMQ on startup
rabbitMQ.connect().catch((error) => {
  log.warning('RabbitMQ connection failed (will retry on first use)', { error: error.message });
});

// AI Job Endpoints

// POST /v1/ai/analyze - Submit image analysis job
app.post('/v1/ai/analyze', async (req: Request, res: Response, next: NextFunction) => {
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

    // Check service availability for graceful degradation
    const { RedisService } = await import('./services/idempotency.js');
    const isRedisAvailable = await RedisService.isHealthy().catch(() => false);
    const isRabbitMQAvailable = await rabbitMQ.isConnectionHealthy().catch(() => false);

    if (!isRabbitMQAvailable) {
      const err: AppError = new Error('Job queue is temporarily unavailable');
      err.statusCode = 503;
      err.code = 'QUEUE_UNAVAILABLE';
      return next(err);
    }

    // Check for existing job (quick check before atomic creation)
    // Only if Redis is available
    let existingJobId: string | null = null;
    if (isRedisAvailable) {
      try {
        existingJobId = await getExistingJobId(idempotencyKey);
        if (existingJobId) {
          const existingJob = await jobStatus.get(existingJobId);
          if (existingJob && existingJob.status !== 'failed') {
            log.info('Returning existing analysis job', { jobId: existingJobId }, requestId);
            const queueDepth = await rabbitMQ.getQueueDepth('ai.analyze');
            return res.json({
              jobId: existingJobId,
              status: existingJob.status,
              estimatedWait: queueDepth * 30,
              queuePosition: queueDepth,
            });
          }
        }
      } catch (error: any) {
        log.warning('Redis check failed, continuing without idempotency', { error: error.message }, requestId);
        // Continue without idempotency check - graceful degradation
      }
    } else {
      log.warning('Redis unavailable, proceeding without idempotency check', {}, requestId);
    }

    // Get queue depth before publishing (for metadata)
    const queueDepth = await rabbitMQ.getQueueDepth('ai.analyze');

    // Use requestId as correlationId for tracking across systems
    const correlationId = requestId;

    // Publish job to queue first
    // Note: If Redis creation fails, we can't easily remove the message from RabbitMQ
    // but the message will be processed and the worker will handle it gracefully
    const jobId = await rabbitMQ.publishJob('ai.analyze', { image }, 10, idempotencyKey, correlationId);

    // Atomically create job with idempotency check, job status, and metadata
    // Only if Redis is available
    let creationResult: { created: boolean; jobId: string; existingJobId?: string };
    
    if (isRedisAvailable) {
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
          },
          {
            // Compensation: If Redis fails, log the orphaned message
            // The message will still be processed by workers, but we log it for monitoring
            compensationCallback: async (failedJobId: string) => {
              log.warning('Redis job creation failed after RabbitMQ publish', {
                jobId: failedJobId,
                idempotencyKey,
                action: 'message_will_be_processed_but_not_tracked',
              }, requestId);
              // Note: We can't easily remove the message from RabbitMQ queue
              // Workers will process it and handle gracefully
            },
          }
        );
      } catch (error: any) {
        log.warning('Failed to create job in Redis, but message published to queue', {
          jobId,
          error: error.message,
          action: 'message_will_be_processed_but_not_tracked',
        }, requestId);
        // Graceful degradation: job is in queue, but not tracked in Redis
        // Workers can still process it, but status tracking won't work
        creationResult = { created: false, jobId };
      }
    } else {
      // Redis unavailable - job is published but not tracked
      log.warning('Redis unavailable, job published to queue without tracking', {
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
app.post('/v1/ai/generate', async (req: Request, res: Response, next: NextFunction) => {
  const requestId = (req as any).requestId;

  try {
    const payload: GenerateJobPayload = req.body;
    const { image, customPrompt, logContent, mode, variant, intensity, mangaPanelConfig } = payload;
    
    // Validate required fields
    if (!image) {
      const err: AppError = new Error('Image is required');
      err.statusCode = 400;
      err.code = 'MISSING_IMAGE';
      return next(err);
    }
    
    // Validate mode if provided
    if (mode && !['standard', 'infographic', 'manga-panel', 'meme'].includes(mode)) {
      const err: AppError = new Error(`Invalid mode: ${mode}`);
      err.statusCode = 400;
      err.code = 'INVALID_MODE';
      return next(err);
    }

    // Generate idempotency key from image + inputs
    const idempotencyKey = generateIdempotencyKey(
      image, 
      customPrompt || '', 
      logContent || '', 
      mode || 'standard'
    );

    // Check service availability for graceful degradation
    const { RedisService } = await import('./services/idempotency.js');
    const isRedisAvailable = await RedisService.isHealthy().catch(() => false);
    const isRabbitMQAvailable = await rabbitMQ.isConnectionHealthy().catch(() => false);

    if (!isRabbitMQAvailable) {
      const err: AppError = new Error('Job queue is temporarily unavailable');
      err.statusCode = 503;
      err.code = 'QUEUE_UNAVAILABLE';
      return next(err);
    }

    // Check for existing job (quick check before atomic creation)
    // Only if Redis is available
    let existingJobId: string | null = null;
    if (isRedisAvailable) {
      try {
        existingJobId = await getExistingJobId(idempotencyKey);
        if (existingJobId) {
          const existingJob = await jobStatus.get(existingJobId);
          if (existingJob && existingJob.status !== 'failed') {
            log.info('Returning existing generation job', { jobId: existingJobId }, requestId);
            const queueDepth = await rabbitMQ.getQueueDepth('ai.generate');
            return res.json({
              jobId: existingJobId,
              status: existingJob.status,
              estimatedWait: queueDepth * 45,
              queuePosition: queueDepth,
            });
          }
        }
      } catch (error: any) {
        log.warning('Redis check failed, continuing without idempotency', { error: error.message }, requestId);
        // Continue without idempotency check - graceful degradation
      }
    } else {
      log.warning('Redis unavailable, proceeding without idempotency check', {}, requestId);
    }

    // Get queue depth before publishing (for metadata)
    const queueDepth = await rabbitMQ.getQueueDepth('ai.generate');

    // Use requestId as correlationId for tracking across systems
    const correlationId = requestId;

    // Publish job to queue first with new payload structure
    const jobId = await rabbitMQ.publishJob(
      'ai.generate',
      payload, // Send full GenerateJobPayload
      10, // High priority
      idempotencyKey,
      correlationId
    );

    // Atomically create job with idempotency check, job status, and metadata
    // Only if Redis is available
    let creationResult: { created: boolean; jobId: string; existingJobId?: string };
    
    if (isRedisAvailable) {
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
          },
          {
            // Compensation: If Redis fails, log the orphaned message
            compensationCallback: async (failedJobId: string) => {
              log.warning('Redis job creation failed after RabbitMQ publish', {
                jobId: failedJobId,
                idempotencyKey,
                action: 'message_will_be_processed_but_not_tracked',
              }, requestId);
            },
          }
        );
      } catch (error: any) {
        log.warning('Failed to create job in Redis, but message published to queue', {
          jobId,
          error: error.message,
          action: 'message_will_be_processed_but_not_tracked',
        }, requestId);
        // Graceful degradation: job is in queue, but not tracked in Redis
        creationResult = { created: false, jobId };
      }
    } else {
      // Redis unavailable - job is published but not tracked
      log.warning('Redis unavailable, job published to queue without tracking', {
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

// GET /v1/ai/jobs/:jobId - Get job status
app.get('/v1/ai/jobs/:jobId', async (req: Request, res: Response, next: NextFunction) => {
  const { jobId } = req.params;
  const requestId = (req as any).requestId;

  try {
    const job = await jobStatus.get(jobId);

    if (!job) {
      const err: AppError = new Error('Job not found');
      err.statusCode = 404;
      err.code = 'JOB_NOT_FOUND';
      return next(err);
    }

    // Update progress and queue position if still pending or processing
    // Calculate more accurate position by considering processing jobs
    if ((job.status === 'pending' || job.status === 'processing') && job.type) {
      const queue = job.type === 'analyze' ? 'ai.analyze' : 'ai.generate';
      const queueDepth = await rabbitMQ.getQueueDepth(queue);
      
      // Get processing jobs count from Redis for more accurate position
      // This accounts for jobs that are being processed but not yet in queue
      try {
        const { RedisService } = await import('./services/idempotency.js');
        const redis = RedisService.getInstance();
        if (redis) {
          // Count jobs in processing state for this queue type
          const pattern = RedisService.getKey('job:*');
          let processingCount = 0;
          let cursor = '0';
          
          // Use SCAN to find processing jobs (limited scan for performance)
          do {
            const scanResult = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 50);
            cursor = scanResult[0];
            const keys = scanResult[1];
            
            if (keys.length > 0) {
              const pipeline = redis.pipeline();
              keys.forEach(key => pipeline.get(key));
              const jobData = await pipeline.exec();
              
              jobData?.forEach(([err, data]) => {
                if (!err && data) {
                  try {
                    const jobInfo = JSON.parse(data as string) as any;
                    if (jobInfo.status === 'processing' && jobInfo.type === job.type) {
                      processingCount++;
                    }
                  } catch {
                    // Ignore parse errors
                  }
                }
              });
            }
          } while (cursor !== '0' && processingCount < 100); // Limit scan for performance
          
          // More accurate position = queue depth + processing count
          const accuratePosition = Math.max(0, queueDepth + processingCount - 1);
          await jobStatus.update(jobId, { queuePosition: accuratePosition });
          job.queuePosition = accuratePosition;
        } else {
          // Fallback to simple queue depth
          await jobStatus.update(jobId, { queuePosition: queueDepth });
          job.queuePosition = queueDepth;
        }
      } catch (error) {
        // Fallback to simple queue depth on error
        await jobStatus.update(jobId, { queuePosition: queueDepth });
        job.queuePosition = queueDepth;
      }
    }

    res.json(job);
  } catch (error: any) {
    log.error('Failed to get job status', { jobId, error: error.message }, requestId);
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

// POST /v1/ai/jobs/:jobId/status - Update job status (internal, called by worker)
app.post('/v1/ai/jobs/:jobId/status', async (req: Request, res: Response, next: NextFunction) => {
  const { jobId } = req.params;
  const { status, result, error } = req.body;
  const requestId = (req as any).requestId;

  try {
    // Simple auth check (in production, use proper authentication)
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${process.env.WORKER_AUTH_TOKEN || 'worker-secret'}`) {
      const err: AppError = new Error('Unauthorized');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }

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

// Start server
const server = app.listen(PORT, () => {
  log.info('Cloud Run service started', {
    port: PORT,
    nodeEnv: process.env.NODE_ENV || 'production',
    bucket: B2_BUCKET,
    ...(process.env.B2_REGION && { region: process.env.B2_REGION }),
    ...(B2_PUBLIC_URL && { publicUrl: B2_PUBLIC_URL }),
    maxFileSize: `${MAX_FILE_SIZE} bytes`,
    rabbitMQ: process.env.CLOUDAMQP_URL ? 'configured' : 'not configured',
    redis: process.env.REDIS_URL ? 'configured' : 'not configured',
  });
});

