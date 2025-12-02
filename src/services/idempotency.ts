import crypto from 'crypto';
import Redis from 'ioredis';

// Singleton Redis instance with best practices
class RedisService {
  private static instance: Redis | null = null;
  private static connectionPromise: Promise<Redis> | null = null;
  private static readonly KEY_PREFIX = 'meowacc:';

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
    });

    try {
      await redis.connect();
      return redis;
    } catch (error) {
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
 */
export async function getExistingJobId(idempotencyKey: string): Promise<string | null> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return null; // Redis not available, skip deduplication
  }

  try {
    const key = RedisService.getKey(`idempotency:${idempotencyKey}`);
    const existingJobId = await redis.get(key);
    return existingJobId;
  } catch (error) {
    console.error('Error checking idempotency:', error);
    return null; // Graceful degradation
  }
}

/**
 * Store idempotency key mapping to jobId
 */
export async function storeIdempotencyKey(
  idempotencyKey: string,
  jobId: string
): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return; // Redis not available, skip
  }

  try {
    const key = RedisService.getKey(`idempotency:${idempotencyKey}`);
    // Store for 1 hour with TTL
    await redis.setex(key, 3600, jobId);
  } catch (error) {
    console.error('Error storing idempotency key:', error);
    // Graceful degradation - continue without caching
  }
}

/**
 * Check if message is duplicate (for worker)
 */
export async function isDuplicate(idempotencyKey: string): Promise<boolean> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return false; // Redis not available, allow processing
  }

  try {
    const key = RedisService.getKey(`dedup:${idempotencyKey}`);
    const exists = await redis.exists(key);
    return exists === 1;
  } catch (error) {
    console.error('Error checking duplicate:', error);
    return false; // Graceful degradation
  }
}

/**
 * Mark message as processed (for worker)
 */
export async function markProcessed(idempotencyKey: string): Promise<void> {
  const redis = RedisService.getInstance();
  if (!redis) {
    return; // Redis not available, skip
  }

  try {
    const key = RedisService.getKey(`dedup:${idempotencyKey}`);
    // Store for 1 hour with TTL
    await redis.setex(key, 3600, '1');
  } catch (error) {
    console.error('Error marking as processed:', error);
    // Graceful degradation
  }
}

// Export disconnect for graceful shutdown
export async function disconnectRedis(): Promise<void> {
  await RedisService.disconnect();
}

