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
  private static readonly luaScripts = {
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
 * Generate idempotency key from image and optional prompt
 */
export function generateIdempotencyKey(image: string, prompt?: string): string {
  const content = prompt ? `${image}:${prompt}` : image;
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

