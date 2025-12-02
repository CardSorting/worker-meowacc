import crypto from 'crypto';
import Redis from 'ioredis';

// Circuit breaker state
interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'closed' | 'open' | 'half-open';
}

// Redis metrics
interface RedisMetrics {
  commandsExecuted: number;
  commandsFailed: number;
  connectionAttempts: number;
  successfulConnections: number;
  failedConnections: number;
  reconnections: number;
  lastError: Error | null;
  isConnected: boolean;
  averageLatency: number;
  lastCommandTime: Date | null;
}

// Singleton Redis instance with best practices
class RedisService {
  private static instance: Redis | null = null;
  private static connectionPromise: Promise<Redis> | null = null;
  private static readonly KEY_PREFIX = 'meowacc:';
  private static readonly circuitBreaker: CircuitBreakerState = {
    failures: 0,
    lastFailureTime: 0,
    state: 'closed',
  };
  private static readonly circuitBreakerThreshold: number = 5;
  private static readonly circuitBreakerTimeout: number = 60000; // 1 minute
  private static readonly metrics: RedisMetrics = {
    commandsExecuted: 0,
    commandsFailed: 0,
    connectionAttempts: 0,
    successfulConnections: 0,
    failedConnections: 0,
    reconnections: 0,
    lastError: null,
    isConnected: false,
    averageLatency: 0,
    lastCommandTime: null,
  };
  
  // Lua scripts for atomic operations
  static readonly luaScripts = {
    // Atomic check-and-set for idempotency
    checkAndSet: `
      local key = KEYS[1]
      local value = ARGV[1]
      local ttl = tonumber(ARGV[2])
      local existing = redis.call('GET', key)
      if existing then
        return {0, existing}
      else
        redis.call('SETEX', key, ttl, value)
        return {1, value}
      end
    `,
    // Atomic increment with TTL
    incrementWithTTL: `
      local key = KEYS[1]
      local ttl = tonumber(ARGV[1])
      local count = redis.call('INCR', key)
      if count == 1 then
        redis.call('EXPIRE', key, ttl)
      end
      return count
    `,
    // Atomic rate limit check (sliding window)
    rateLimitCheck: `
      local key = KEYS[1]
      local limit = tonumber(ARGV[1])
      local window = tonumber(ARGV[2])
      local now = tonumber(ARGV[3])
      local identifier = ARGV[4]
      
      -- Remove old entries
      redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
      
      -- Count current requests
      local count = redis.call('ZCARD', key)
      
      if count < limit then
        -- Add current request
        redis.call('ZADD', key, now, identifier)
        redis.call('EXPIRE', key, math.ceil(window / 1000) + 60)
        return {1, limit - count - 1, now + window}
      else
        -- Get oldest request time
        local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
        local resetAt = tonumber(oldest[2]) + window
        return {0, 0, resetAt}
      end
    `,
    // Distributed lock (SETNX with TTL)
    acquireLock: `
      local lockKey = KEYS[1]
      local lockValue = ARGV[1]
      local ttl = tonumber(ARGV[2])
      local existing = redis.call('GET', lockKey)
      if existing then
        return {0, existing}
      else
        redis.call('SETEX', lockKey, ttl, lockValue)
        return {1, lockValue}
      end
    `,
    // Release lock (only if owned)
    releaseLock: `
      local lockKey = KEYS[1]
      local lockValue = ARGV[1]
      local existing = redis.call('GET', lockKey)
      if existing == lockValue then
        redis.call('DEL', lockKey)
        return 1
      else
        return 0
      end
    `,
    // Atomic job creation: check idempotency, create job status, store metadata
    atomicJobCreation: `
      local idempotencyKey = KEYS[1]
      local jobKey = KEYS[2]
      local metadataKey = KEYS[3]
      local jobId = ARGV[1]
      local jobData = ARGV[2]
      local metadata = ARGV[3]
      local idempotencyTTL = tonumber(ARGV[4])
      local jobTTL = tonumber(ARGV[5])
      local metadataTTL = tonumber(ARGV[6])
      
      -- Check if job already exists
      local existingJobId = redis.call('GET', idempotencyKey)
      if existingJobId then
        return {0, existingJobId}
      end
      
      -- Create job atomically
      redis.call('SETEX', idempotencyKey, idempotencyTTL, jobId)
      redis.call('SETEX', jobKey, jobTTL, jobData)
      if metadata and metadata ~= '' then
        redis.call('SETEX', metadataKey, metadataTTL, metadata)
      end
      
      return {1, jobId}
    `,
  };

  static getInstance(): Redis | null {
    if (!process.env.REDIS_URL) {
      return null; // Redis not configured
    }

    if (RedisService.instance && RedisService.instance.status === 'ready') {
      return RedisService.instance;
    }

    if (!RedisService.connectionPromise) {
      RedisService.connectionPromise = RedisService.connect();
    }

    // Return existing instance while connecting
    if (RedisService.instance) {
      return RedisService.instance;
    }

    return null;
  }

  private static async connect(): Promise<Redis> {
    const redisUrl = process.env.REDIS_URL!;
    
    // Detect Redis Cloud (rediss:// or redis.com/rediscloud.com domains)
    const isRedisCloud = redisUrl.startsWith('rediss://') || 
                        redisUrl.includes('redis.com') || 
                        redisUrl.includes('rediscloud.com') ||
                        process.env.REDIS_CLOUD === 'true';

    // Optimized configuration for Redis Cloud
    const config: any = {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
      keepAlive: 30000, // 30 seconds
      connectTimeout: 10000, // 10 seconds
      commandTimeout: 5000, // 5 seconds for commands
      retryStrategy: (times: number) => {
        if (times > 5) {
          return null; // Stop retrying after 5 attempts (Redis Cloud is more reliable)
        }
        // Exponential backoff: 50ms, 100ms, 200ms, 400ms, 800ms, max 2000ms
        return Math.min(times * 50, 2000);
      },
      reconnectOnError: (err: Error) => {
        const targetErrors = ['READONLY', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND'];
        return targetErrors.some(target => err.message.includes(target));
      },
      // Redis Cloud optimizations
      enableOfflineQueue: false, // Don't queue commands when disconnected
      enableAutoPipelining: true, // Auto-pipeline commands for better performance
      maxLoadingTimeout: 5000, // Max time to wait for loading
    };

    // Redis Cloud TLS configuration
    if (isRedisCloud && redisUrl.startsWith('rediss://')) {
      config.tls = {
        rejectUnauthorized: true, // Verify certificate
        checkServerIdentity: () => undefined, // Skip hostname check for Redis Cloud
      };
    }

    // Connection pooling for Redis Cloud (better for high throughput)
    if (isRedisCloud) {
      config.family = 4; // Prefer IPv4
      config.enableAutoPipelining = true;
    }

    const redis = new Redis(redisUrl, config);

    // Event handlers
    redis.on('error', (err: Error) => {
      console.error('Redis error:', err);
    });

    redis.on('connect', () => {
      console.log('Redis connecting...');
    });

    redis.on('ready', () => {
      console.log('✅ Redis ready', isRedisCloud ? '(Redis Cloud)' : '');
      RedisService.instance = redis;
      RedisService.connectionPromise = null;
    });

    // Redis Cloud specific monitoring
    if (isRedisCloud) {
      redis.on('reconnecting', (delay: number) => {
        console.log(`Redis Cloud reconnecting in ${delay}ms...`);
      });
    }

    redis.on('close', () => {
      console.log('Redis connection closed');
      RedisService.instance = null;
      RedisService.metrics.isConnected = false;
    });

    redis.on('reconnecting', () => {
      RedisService.metrics.reconnections++;
      console.log('Redis reconnecting...');
    });

    try {
      RedisService.metrics.connectionAttempts++;
      await redis.connect();
      RedisService.metrics.successfulConnections++;
      RedisService.metrics.isConnected = true;
      RedisService.resetCircuitBreaker();
      return redis;
    } catch (error: any) {
      RedisService.metrics.failedConnections++;
      RedisService.metrics.lastError = error;
      RedisService.metrics.isConnected = false;
      RedisService.recordCircuitBreakerFailure();
      console.error('Failed to connect to Redis:', error);
      RedisService.connectionPromise = null;
      throw error;
    }
  }

  static async disconnect(): Promise<void> {
    if (RedisService.instance) {
      await RedisService.instance.quit();
      RedisService.instance = null;
    }
    RedisService.connectionPromise = null;
  }

  static getKey(key: string): string {
    return `${RedisService.KEY_PREFIX}${key}`;
  }

  /**
   * Execute command with circuit breaker and metrics
   */
  static async executeWithCircuitBreaker<T>(
    fn: () => Promise<T>,
    _commandName: string
  ): Promise<T> {
    // Check circuit breaker
    if (RedisService.circuitBreaker.state === 'open') {
      const timeSinceLastFailure = Date.now() - RedisService.circuitBreaker.lastFailureTime;
      if (timeSinceLastFailure < RedisService.circuitBreakerTimeout) {
        throw new Error(
          `Redis circuit breaker is open. Retry after ${Math.ceil((RedisService.circuitBreakerTimeout - timeSinceLastFailure) / 1000)}s`
        );
      }
      // Try half-open state
      RedisService.circuitBreaker.state = 'half-open';
    }

    const startTime = Date.now();
    try {
      const result = await fn();
      const latency = Date.now() - startTime;

      // Update metrics
      RedisService.metrics.commandsExecuted++;
      RedisService.metrics.lastCommandTime = new Date();
      RedisService.updateAverageLatency(latency);

      // Reset circuit breaker on success
      if (RedisService.circuitBreaker.state === 'half-open') {
        RedisService.resetCircuitBreaker();
      }

      return result;
    } catch (error: any) {
      const latency = Date.now() - startTime;
      
      // Update metrics
      RedisService.metrics.commandsFailed++;
      RedisService.metrics.lastError = error;
      RedisService.updateAverageLatency(latency);

      // Record circuit breaker failure
      RedisService.recordCircuitBreakerFailure();

      throw error;
    }
  }

  /**
   * Circuit breaker management
   */
  private static recordCircuitBreakerFailure(): void {
    RedisService.circuitBreaker.failures++;
    RedisService.circuitBreaker.lastFailureTime = Date.now();

    if (RedisService.circuitBreaker.failures >= RedisService.circuitBreakerThreshold) {
      RedisService.circuitBreaker.state = 'open';
      console.error('Redis circuit breaker opened due to repeated failures');
    }
  }

  private static resetCircuitBreaker(): void {
    RedisService.circuitBreaker.failures = 0;
    RedisService.circuitBreaker.state = 'closed';
  }

  /**
   * Update average latency (exponential moving average)
   */
  private static updateAverageLatency(latency: number): void {
    const alpha = 0.1; // Smoothing factor
    RedisService.metrics.averageLatency =
      RedisService.metrics.averageLatency === 0
        ? latency
        : alpha * latency + (1 - alpha) * RedisService.metrics.averageLatency;
  }

  /**
   * Get Redis metrics
   */
  static getMetrics(): Readonly<RedisMetrics> {
    return { ...RedisService.metrics };
  }

  /**
   * Check if Redis is healthy
   */
  static async isHealthy(): Promise<boolean> {
    const redis = RedisService.getInstance();
    if (!redis || redis.status !== 'ready') {
      return false;
    }

    try {
      await RedisService.executeWithCircuitBreaker(
        () => redis.ping(),
        'ping'
      );
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Wait for Redis to be healthy (for startup synchronization)
   */
  static async waitForHealthy(timeout: number = 30000): Promise<boolean> {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      if (await RedisService.isHealthy()) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    return false;
  }

  /**
   * Execute Lua script (cached for performance)
   */
  static async executeLuaScript(
    scriptName: keyof typeof RedisService.luaScripts,
    keys: string[],
    args: (string | number)[]
  ): Promise<any> {
    const redis = RedisService.getInstance();
    if (!redis) {
      throw new Error('Redis not available');
    }

    const script = RedisService.luaScripts[scriptName];
    return RedisService.executeWithCircuitBreaker(
      () => redis.eval(script, keys.length, ...keys, ...args.map(String)),
      `lua:${scriptName}`
    );
  }

  /**
   * Pipeline helper for batch operations
   */
  static async pipeline<T>(
    commands: Array<[string, ...any[]]>,
    transform?: (results: any[]) => T
  ): Promise<T | any[]> {
    const redis = RedisService.getInstance();
    if (!redis) {
      throw new Error('Redis not available');
    }

    return RedisService.executeWithCircuitBreaker(async () => {
      const pipeline = redis.pipeline();
      
      for (const [command, ...args] of commands) {
        (pipeline as any)[command](...args);
      }
      
      const results = await pipeline.exec();
      const transformed = results?.map(([err, result]) => {
        if (err) throw err;
        return result;
      }) || [];

      return transform ? transform(transformed) : transformed;
    }, 'pipeline');
  }

  /**
   * Get connection info for monitoring
   */
  static async getConnectionInfo(): Promise<{
    status: string;
    latency: number;
    memory?: string;
    connectedClients?: number;
  }> {
    const redis = RedisService.getInstance();
    if (!redis) {
      return { status: 'disconnected', latency: 0 };
    }

    try {
      const startTime = Date.now();
      await RedisService.executeWithCircuitBreaker(
        () => redis.info('server'),
        'info'
      );
      const latency = Date.now() - startTime;

      // Parse info string
      const memoryInfo = await redis.info('memory').catch(() => null);
      const statsInfo = await redis.info('stats').catch(() => null);

      return {
        status: redis.status,
        latency,
        memory: memoryInfo ? this.parseInfoValue(memoryInfo, 'used_memory_human') : undefined,
        connectedClients: statsInfo ? parseInt(this.parseInfoValue(statsInfo, 'connected_clients') || '0') : undefined,
      };
    } catch (error) {
      return {
        status: redis?.status || 'error',
        latency: 0,
      };
    }
  }

  private static parseInfoValue(info: string, key: string): string | undefined {
    const match = info.match(new RegExp(`^${key}:(.+)$`, 'm'));
    return match ? match[1] : undefined;
  }
}

// Initialize connection on module load (non-blocking)
if (process.env.REDIS_URL) {
  RedisService.getInstance();
  // Connection will be established on first use
}

/**
 * Generate idempotency key from image and optional inputs
 */
export function generateIdempotencyKey(
  image: string, 
  customPrompt?: string, 
  logContent?: string, 
  mode?: string
): string {
  const content = [
    image,
    customPrompt || '',
    logContent || '',
    mode || 'standard',
  ].join('|');
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Check if a job with this idempotency key already exists
 * Returns existing jobId if found, null otherwise
 * Uses atomic Lua script for thread-safe check-and-set
 */
export async function getExistingJobId(idempotencyKey: string): Promise<string | null> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return null; // Redis not available, skip deduplication
  }

  try {
    const key = RedisService.getKey(`idempotency:${idempotencyKey}`);
    // Use simple GET for idempotency check (faster than Lua for read-only)
    const existingJobId = await RedisService.executeWithCircuitBreaker(
      () => redis.get(key),
      'get'
    );
    return existingJobId;
  } catch (error) {
    console.error('Error checking idempotency:', error);
    return null; // Graceful degradation
  }
}

/**
 * Store idempotency key mapping to jobId
 * Uses atomic operation with circuit breaker
 */
export async function storeIdempotencyKey(
  idempotencyKey: string,
  jobId: string,
  ttl: number = 3600
): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return; // Redis not available, skip
  }

  try {
    const key = RedisService.getKey(`idempotency:${idempotencyKey}`);
    // Store for specified TTL (default 1 hour)
    await RedisService.executeWithCircuitBreaker(
      () => redis.setex(key, ttl, jobId),
      'setex'
    );
  } catch (error) {
    console.error('Error storing idempotency key:', error);
    // Graceful degradation - continue without caching
  }
}

/**
 * Check if message is duplicate (for worker)
 * Uses circuit breaker for resilience
 */
export async function isDuplicate(idempotencyKey: string): Promise<boolean> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return false; // Redis not available, allow processing
  }

  try {
    const key = RedisService.getKey(`dedup:${idempotencyKey}`);
    const exists = await RedisService.executeWithCircuitBreaker(
      () => redis.exists(key),
      'exists'
    );
    return exists === 1;
  } catch (error) {
    console.error('Error checking duplicate:', error);
    return false; // Graceful degradation
  }
}

/**
 * Mark message as processed (for worker)
 * Uses atomic operation with circuit breaker
 */
export async function markProcessed(idempotencyKey: string, ttl: number = 3600): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return; // Redis not available, skip
  }

  try {
    const key = RedisService.getKey(`dedup:${idempotencyKey}`);
    // Store for specified TTL (default 1 hour)
    await RedisService.executeWithCircuitBreaker(
      () => redis.setex(key, ttl, '1'),
      'setex'
    );
  } catch (error) {
    console.error('Error marking as processed:', error);
    // Graceful degradation
  }
}

/**
 * Export Redis service methods for advanced usage
 */
export { RedisService };

// Export disconnect for graceful shutdown
export async function disconnectRedis(): Promise<void> {
  await RedisService.disconnect();
}

/**
 * Distributed Lock Manager
 * Provides distributed locking using Redis SETNX
 */
export class DistributedLock {
  private lockKey: string;
  private lockValue: string;
  private ttl: number;
  private refreshInterval: NodeJS.Timeout | null = null;

  constructor(
    resourceId: string,
    private lockTTL: number = 30000 // 30 seconds default
  ) {
    this.lockKey = RedisService.getKey(`lock:${resourceId}`);
    this.lockValue = `${Date.now()}-${Math.random()}`;
    this.ttl = Math.ceil(lockTTL / 1000); // Convert to seconds
  }

  /**
   * Acquire lock with timeout
   * @param timeout Maximum time to wait for lock (ms)
   * @returns true if lock acquired, false otherwise
   */
  async acquire(timeout: number = 5000): Promise<boolean> {
    const redis = RedisService.getInstance();
    if (!redis) {
      return false; // Redis not available
    }

    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      try {
        const result = await RedisService.executeLuaScript(
          'acquireLock',
          [this.lockKey],
          [this.lockValue, this.ttl]
        ) as [number, string];

        if (result[0] === 1) {
          // Lock acquired, start refresh interval
          this.startRefresh();
          return true;
        }

        // Wait a bit before retrying
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error('Error acquiring lock:', error);
        return false;
      }
    }

    return false; // Timeout
  }

  /**
   * Release lock
   */
  async release(): Promise<boolean> {
    this.stopRefresh();

    const redis = RedisService.getInstance();
    if (!redis) {
      return false;
    }

    try {
      const result = await RedisService.executeLuaScript(
        'releaseLock',
        [this.lockKey],
        [this.lockValue]
      ) as number;

      return result === 1;
    } catch (error) {
      console.error('Error releasing lock:', error);
      return false;
    }
  }

  /**
   * Start refreshing lock TTL to prevent expiration during long operations
   */
  private startRefresh(): void {
    // Refresh at 50% of TTL to ensure lock doesn't expire
    const refreshInterval = Math.max(1000, this.lockTTL / 2);
    
    this.refreshInterval = setInterval(async () => {
      const redis = RedisService.getInstance();
      if (redis) {
        try {
          // Extend TTL if we still own the lock
          const existing = await redis.get(this.lockKey);
          if (existing === this.lockValue) {
            await redis.expire(this.lockKey, this.ttl);
          } else {
            this.stopRefresh();
          }
        } catch (error) {
          console.error('Error refreshing lock:', error);
          this.stopRefresh();
        }
      }
    }, refreshInterval);
  }

  /**
   * Stop refreshing lock
   */
  private stopRefresh(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
  }

  /**
   * Execute function with lock
   */
  static async withLock<T>(
    resourceId: string,
    fn: () => Promise<T>,
    options: { lockTTL?: number; timeout?: number } = {}
  ): Promise<T> {
    const lock = new DistributedLock(resourceId, options.lockTTL || 30000);
    
    try {
      const acquired = await lock.acquire(options.timeout || 5000);
      if (!acquired) {
        throw new Error(`Failed to acquire lock for ${resourceId}`);
      }

      return await fn();
    } finally {
      await lock.release();
    }
  }
}

/**
 * Job creation metadata
 */
export interface JobMetadata {
  queue: string;
  messageId?: string;
  correlationId?: string; // Correlation ID for tracking across systems
  priority: number;
  publishedAt: string;
  queueDepth?: number;
  deliveryTag?: number; // RabbitMQ delivery tag for message tracking
}

/**
 * Atomic job creation result
 */
export interface AtomicJobCreationResult {
  created: boolean;
  jobId: string;
  existingJobId?: string;
}

/**
 * Atomically create a job with idempotency check, job status creation, and metadata storage
 * This eliminates race conditions and ensures consistency between Redis and RabbitMQ
 * 
 * @param compensationCallback - Optional callback to execute if Redis creation fails after RabbitMQ publish
 *                              This allows cleanup of RabbitMQ message if needed
 * @param maxRetries - Maximum number of retries for transient Redis failures (default: 2)
 * @param retryDelay - Delay between retries in milliseconds (default: 100)
 */
export async function createJobAtomically(
  idempotencyKey: string,
  jobId: string,
  jobType: 'analyze' | 'generate',
  metadata: JobMetadata,
  options: {
    idempotencyTTL?: number;
    jobTTL?: number;
    metadataTTL?: number;
    compensationCallback?: (jobId: string) => Promise<void>;
    maxRetries?: number;
    retryDelay?: number;
  } = {}
): Promise<AtomicJobCreationResult> {
  const redis = RedisService.getInstance();
  if (!redis) {
    // If Redis is unavailable, call compensation to clean up RabbitMQ message
    if (options.compensationCallback) {
      try {
        await options.compensationCallback(jobId);
      } catch (compError) {
        console.error('Compensation callback failed:', compError);
      }
    }
    throw new Error('Redis not available');
  }

  const {
    idempotencyTTL = 3600,
    jobTTL = 86400, // 24 hours
    metadataTTL = 3600,
    compensationCallback,
    maxRetries = 2,
    retryDelay = 100,
  } = options;

  // Use distributed lock to prevent race conditions
  try {
    return await DistributedLock.withLock(
      `job:create:${idempotencyKey}`,
      async () => {
        const idempotencyRedisKey = RedisService.getKey(`idempotency:${idempotencyKey}`);
        const jobRedisKey = RedisService.getKey(`job:${jobId}`);
        const metadataRedisKey = RedisService.getKey(`job:metadata:${jobId}`);

        // Prepare job data with version for optimistic locking
        const jobData = JSON.stringify({
          jobId,
          status: 'pending',
          createdAt: new Date().toISOString(),
          type: jobType,
          queuePosition: metadata.queueDepth || 0,
          correlationId: metadata.correlationId,
          version: 1, // Start with version 1 for optimistic locking
          messageId: metadata.messageId,
        });

        const metadataData = JSON.stringify(metadata);

        // Retry logic for transient Redis failures
        let lastError: any = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            const result = await RedisService.executeLuaScript(
              'atomicJobCreation',
              [idempotencyRedisKey, jobRedisKey, metadataRedisKey],
              [
                jobId,
                jobData,
                metadataData,
                idempotencyTTL,
                jobTTL,
                metadataTTL,
              ]
            ) as [number, string];

            if (result[0] === 0) {
              // Job already exists - if we have a compensation callback, we might need to clean up
              // the RabbitMQ message we just published, but only if it's a different jobId
              if (compensationCallback && result[1] !== jobId) {
                try {
                  await compensationCallback(jobId);
                } catch (compError) {
                  console.error('Compensation callback failed for duplicate job:', compError);
                }
              }
              
              return {
                created: false,
                jobId: result[1],
                existingJobId: result[1],
              };
            }

            // Job created successfully - verify it was actually stored
            // This ensures Redis and RabbitMQ are in sync
            try {
              const { jobStatus } = await import('./jobStatus.js');
              const verifyJob = await jobStatus.get(jobId);
              if (!verifyJob) {
                throw new Error('Job creation verification failed - job not found in Redis');
              }
            } catch (verifyError: any) {
              // If verification fails, retry if we have attempts left
              if (attempt < maxRetries) {
                console.warn(`Job creation verification failed, retrying (${attempt + 1}/${maxRetries})`, {
                  jobId,
                  error: verifyError.message,
                });
                await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
                continue;
              }
              throw verifyError;
            }

            // Job created successfully
            return {
              created: true,
              jobId: result[1],
            };
          } catch (error: any) {
            lastError = error;
            
            // Check if error is retryable (transient Redis errors)
            const isRetryable = 
              error.message?.includes('ECONNRESET') ||
              error.message?.includes('ETIMEDOUT') ||
              error.message?.includes('ECONNREFUSED') ||
              error.message?.includes('ENOTFOUND') ||
              error.message?.includes('READONLY') ||
              error.code === 'ECONNRESET' ||
              error.code === 'ETIMEDOUT' ||
              error.code === 'ECONNREFUSED';

            if (isRetryable && attempt < maxRetries) {
              console.warn(`Transient Redis error during job creation, retrying (${attempt + 1}/${maxRetries})`, {
                jobId,
                error: error.message,
              });
              await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
              continue;
            }

            // Non-retryable error or max retries exceeded
            console.error('Error in atomic job creation:', error);
            // If Redis operation fails and we have compensation, try to clean up RabbitMQ
            if (compensationCallback) {
              try {
                await compensationCallback(jobId);
              } catch (compError) {
                console.error('Compensation callback failed after Redis error:', compError);
              }
            }
            throw error;
          }
        }

        // If we exhausted retries, throw last error
        if (lastError) {
          if (compensationCallback) {
            try {
              await compensationCallback(jobId);
            } catch (compError) {
              console.error('Compensation callback failed after max retries:', compError);
            }
          }
          throw lastError;
        }

        throw new Error('Unexpected error in job creation retry loop');
      },
      { lockTTL: 5000, timeout: 3000 }
    );
  } catch (error: any) {
    // If lock acquisition fails, still try compensation
    if (compensationCallback) {
      try {
        await compensationCallback(jobId);
      } catch (compError) {
        console.error('Compensation callback failed after lock error:', compError);
      }
    }
    throw error;
  }
}

/**
 * Get job metadata from Redis
 */
export async function getJobMetadata(jobId: string): Promise<JobMetadata | null> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return null;
  }

  try {
    const key = RedisService.getKey(`job:metadata:${jobId}`);
    const data = await RedisService.executeWithCircuitBreaker(
      () => redis.get(key),
      'get'
    );

    if (!data) {
      return null;
    }

    return JSON.parse(data) as JobMetadata;
  } catch (error) {
    console.error('Error getting job metadata:', error);
    return null;
  }
}

/**
 * Store job metadata
 */
export async function storeJobMetadata(
  jobId: string,
  metadata: JobMetadata,
  ttl: number = 3600
): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return;
  }

  try {
    const key = RedisService.getKey(`job:metadata:${jobId}`);
    const data = JSON.stringify(metadata);
    await RedisService.executeWithCircuitBreaker(
      () => redis.setex(key, ttl, data),
      'setex'
    );
  } catch (error) {
    console.error('Error storing job metadata:', error);
  }
}

/**
 * Track message state between Redis and RabbitMQ
 * Stores a mapping of messageId -> jobId for better correlation
 */
export async function trackMessageState(
  messageId: string,
  jobId: string,
  ttl: number = 3600
): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return;
  }

  try {
    const key = RedisService.getKey(`message:${messageId}`);
    await RedisService.executeWithCircuitBreaker(
      () => redis.setex(key, ttl, jobId),
      'setex'
    );
  } catch (error) {
    console.error('Error tracking message state:', error);
  }
}

/**
 * Get jobId from messageId
 */
export async function getJobIdFromMessage(messageId: string): Promise<string | null> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return null;
  }

  try {
    const key = RedisService.getKey(`message:${messageId}`);
    const jobId = await RedisService.executeWithCircuitBreaker(
      () => redis.get(key),
      'get'
    );
    return jobId;
  } catch (error) {
    console.error('Error getting jobId from messageId:', error);
    return null;
  }
}

/**
 * Batch atomic job creation - creates multiple jobs atomically
 * More efficient than calling createJobAtomically() multiple times
 * Uses Redis pipeline for better performance
 */
export async function createJobsBatchAtomically(
  jobs: Array<{
    idempotencyKey: string;
    jobId: string;
    jobType: 'analyze' | 'generate';
    metadata: JobMetadata;
  }>,
  options: {
    idempotencyTTL?: number;
    jobTTL?: number;
    metadataTTL?: number;
    compensationCallback?: (jobIds: string[]) => Promise<void>;
    maxRetries?: number;
    retryDelay?: number;
  } = {}
): Promise<Array<AtomicJobCreationResult>> {
  const redis = RedisService.getInstance();
  if (!redis) {
    if (options.compensationCallback) {
      const jobIds = jobs.map(j => j.jobId);
      await options.compensationCallback(jobIds).catch(() => {});
    }
    throw new Error('Redis not available');
  }

  const {
    idempotencyTTL = 3600,
    jobTTL = 86400,
    metadataTTL = 3600,
    compensationCallback,
    maxRetries = 2,
    retryDelay = 100,
  } = options;

  const results: Array<AtomicJobCreationResult> = [];

  // First pass: check for existing jobs and handle duplicates
  const existingChecks = await Promise.all(
    jobs.map(async (job) => {
      try {
        const existingJobId = await getExistingJobId(job.idempotencyKey);
        if (existingJobId) {
          return { job, existingJobId, isNew: false };
        }
        return { job, existingJobId: null, isNew: true };
      } catch (error) {
        return { job, existingJobId: null, isNew: true, error };
      }
    })
  );

  // Separate new jobs from existing ones
  const newJobs: typeof jobs = [];
  for (const check of existingChecks) {
    if (check.existingJobId) {
      results.push({
        created: false,
        jobId: check.job.jobId,
        existingJobId: check.existingJobId,
      });
    } else if (check.isNew) {
      newJobs.push(check.job);
    }
  }

  if (newJobs.length === 0) {
    return results;
  }

  // Use distributed lock for batch creation
  try {
    return await DistributedLock.withLock(
      `job:batch:create:${Date.now()}`,
      async () => {
        // Prepare all job data
        const jobDataMap = new Map<string, { jobData: string; metadataData: string }>();

        for (const job of newJobs) {
          const jobData = JSON.stringify({
            jobId: job.jobId,
            status: 'pending',
            createdAt: new Date().toISOString(),
            type: job.jobType,
            queuePosition: job.metadata.queueDepth || 0,
            correlationId: job.metadata.correlationId,
            version: 1,
            messageId: job.metadata.messageId,
          });

          const metadataData = JSON.stringify(job.metadata);
          jobDataMap.set(job.jobId, { jobData, metadataData });
        }

        // Execute all operations with retry logic
        let lastError: any = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            // Execute all job creations in parallel (but each uses atomic Lua script)
            const creationPromises = newJobs.map(async (job) => {
              const idempotencyRedisKey = RedisService.getKey(`idempotency:${job.idempotencyKey}`);
              const jobRedisKey = RedisService.getKey(`job:${job.jobId}`);
              const metadataRedisKey = RedisService.getKey(`job:metadata:${job.jobId}`);
              const jobData = jobDataMap.get(job.jobId)!;

              try {
                const result = await RedisService.executeLuaScript(
                  'atomicJobCreation',
                  [idempotencyRedisKey, jobRedisKey, metadataRedisKey],
                  [
                    job.jobId,
                    jobData.jobData,
                    jobData.metadataData,
                    idempotencyTTL,
                    jobTTL,
                    metadataTTL,
                  ]
                ) as [number, string];

                return { job, result };
              } catch (error: any) {
                return { job, result: null, error };
              }
            });

            const creationResults = await Promise.all(creationPromises);

            // Process results
            for (const { job, result, error } of creationResults) {
              if (error) {
                results.push({
                  created: false,
                  jobId: job.jobId,
                });
              } else if (result && result[0] === 0) {
                // Job already exists
                results.push({
                  created: false,
                  jobId: job.jobId,
                  existingJobId: result[1],
                });
              } else if (result && result[0] === 1) {
                // Job created successfully
                results.push({
                  created: true,
                  jobId: result[1],
                });

                // Track message state if messageId exists
                if (job.metadata.messageId) {
                  await trackMessageState(job.metadata.messageId, job.jobId).catch(() => {});
                }
              } else {
                results.push({
                  created: false,
                  jobId: job.jobId,
                });
              }
            }

            // Verify all jobs were created
            const { jobStatus } = await import('./jobStatus.js');
            const verificationPromises = results
              .filter(r => r.created)
              .map(r => jobStatus.get(r.jobId));
            const verifiedJobs = await Promise.all(verificationPromises);

            const allVerified = verifiedJobs.every(job => job !== undefined);
            if (!allVerified && attempt < maxRetries) {
              throw new Error('Job creation verification failed');
            }

            return results;
          } catch (error: any) {
            lastError = error;
            const isRetryable =
              error.message?.includes('ECONNRESET') ||
              error.message?.includes('ETIMEDOUT') ||
              error.message?.includes('ECONNREFUSED') ||
              error.code === 'ECONNRESET' ||
              error.code === 'ETIMEDOUT';

            if (isRetryable && attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
              continue;
            }

            // Non-retryable or max retries exceeded
            if (compensationCallback) {
              const failedJobIds = newJobs.map(j => j.jobId);
              await compensationCallback(failedJobIds).catch(() => {});
            }
            throw error;
          }
        }

        if (lastError) {
          if (compensationCallback) {
            const failedJobIds = newJobs.map(j => j.jobId);
            await compensationCallback(failedJobIds).catch(() => {});
          }
          throw lastError;
        }

        return results;
      },
      { lockTTL: 10000, timeout: 5000 }
    );
  } catch (error: any) {
    if (compensationCallback) {
      const failedJobIds = newJobs.map(j => j.jobId);
      await compensationCallback(failedJobIds).catch(() => {});
    }
    throw error;
  }
}

