/**
 * Lightweight In-Memory Cache Service
 * 
 * Provides fast access to frequently accessed data to reduce database load.
 * Uses LRU (Least Recently Used) eviction policy.
 * 
 * This is a simple in-memory cache. For production at scale, consider Redis.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  accessedAt: number;
  hits: number;
}

interface CacheMetrics {
  hits: number;
  misses: number;
  evictions: number;
  entries: number;
  hitRate: number;
}

class CacheService {
  private static readonly DEFAULT_TTL = 300000; // 5 minutes
  private static readonly DEFAULT_MAX_SIZE = 1000; // Max entries
  private static readonly CLEANUP_INTERVAL = 60000; // 1 minute

  private cache: Map<string, CacheEntry<any>> = new Map();
  private metrics: CacheMetrics = {
    hits: 0,
    misses: 0,
    evictions: 0,
    entries: 0,
    hitRate: 0,
  };
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Start periodic cleanup
    this.startCleanup();
  }

  /**
   * Get value from cache
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.metrics.misses++;
      this.updateHitRate();
      return null;
    }

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.metrics.misses++;
      this.metrics.entries = this.cache.size;
      this.updateHitRate();
      return null;
    }

    // Update access time and hit count
    entry.accessedAt = Date.now();
    entry.hits++;

    this.metrics.hits++;
    this.updateHitRate();

    return entry.value as T;
  }

  /**
   * Set value in cache
   */
  set<T>(key: string, value: T, ttl: number = CacheService.DEFAULT_TTL): void {
    // Evict if cache is full
    if (this.cache.size >= CacheService.DEFAULT_MAX_SIZE && !this.cache.has(key)) {
      this.evictLRU();
    }

    const expiresAt = Date.now() + ttl;
    this.cache.set(key, {
      value,
      expiresAt,
      accessedAt: Date.now(),
      hits: 0,
    });

    this.metrics.entries = this.cache.size;
  }

  /**
   * Delete value from cache
   */
  delete(key: string): boolean {
    const deleted = this.cache.delete(key);
    if (deleted) {
      this.metrics.entries = this.cache.size;
    }
    return deleted;
  }

  /**
   * OPTIMIZATION: Delete multiple keys matching a pattern
   * Useful for invalidating related cache entries
   */
  deletePattern(pattern: string | RegExp): number {
    let deleted = 0;
    const regex = typeof pattern === 'string' 
      ? new RegExp(pattern.replace(/\*/g, '.*'))
      : pattern;

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        deleted++;
      }
    }

    if (deleted > 0) {
      this.metrics.entries = this.cache.size;
    }

    return deleted;
  }

  /**
   * OPTIMIZATION: Invalidate cache entries related to a job
   * Invalidates job status, queue depth, and related entries
   */
  invalidateJobRelated(jobId: string): void {
    const patterns = [
      `job:${jobId}`,
      `queue_update:${jobId}`,
      `idempotency:.*`, // Note: This is broad, but idempotency keys are short-lived
    ];

    for (const pattern of patterns) {
      this.deletePattern(pattern);
    }
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
    this.metrics.entries = 0;
    this.metrics.hits = 0;
    this.metrics.misses = 0;
    this.metrics.hitRate = 0;
  }

  /**
   * Check if key exists and is not expired
   */
  has(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) {
      return false;
    }

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.metrics.entries = this.cache.size;
      return false;
    }

    return true;
  }

  /**
   * Get or compute and cache value
   */
  async getOrSet<T>(
    key: string,
    fn: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const value = await fn();
    this.set(key, value, ttl);
    return value;
  }

  /**
   * Evict least recently used entry
   */
  private evictLRU(): void {
    if (this.cache.size === 0) {
      return;
    }

    let oldestKey: string | null = null;
    let oldestAccessTime = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.accessedAt < oldestAccessTime) {
        oldestAccessTime = entry.accessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      this.metrics.evictions++;
      this.metrics.entries = this.cache.size;
    }
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      this.metrics.entries = this.cache.size;
    }
  }

  /**
   * Start periodic cleanup
   */
  private startCleanup(): void {
    if (this.cleanupInterval) {
      return;
    }

    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, CacheService.CLEANUP_INTERVAL);
  }

  /**
   * Stop periodic cleanup
   */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Update hit rate
   */
  private updateHitRate(): void {
    const total = this.metrics.hits + this.metrics.misses;
    this.metrics.hitRate = total > 0 ? (this.metrics.hits / total) * 100 : 0;
  }

  /**
   * Get cache metrics
   */
  getMetrics(): Readonly<CacheMetrics> {
    return {
      ...this.metrics,
      hitRate: Math.round(this.metrics.hitRate * 100) / 100,
    };
  }

  /**
   * Get cache size
   */
  size(): number {
    return this.cache.size;
  }

  /**
   * Reset metrics (keep cache entries)
   */
  resetMetrics(): void {
    this.metrics.hits = 0;
    this.metrics.misses = 0;
    this.metrics.evictions = 0;
    this.metrics.hitRate = 0;
  }
}

// Singleton instance
export const cacheService = new CacheService();

// Export for testing or advanced usage
export { CacheService };

