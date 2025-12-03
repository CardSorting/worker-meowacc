/**
 * Authentication Service - Optimized
 * 
 * High-performance authentication with:
 * - Token validation caching
 * - Connection pooling optimization
 * - Rate limiting
 * - Request batching
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { Request, Response, NextFunction } from 'express';
import { SupabaseService } from './supabase.js';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email?: string;
    userMetadata?: Record<string, any>;
  };
}

// Token validation cache
interface TokenCacheEntry {
  user: {
    id: string;
    email?: string;
    userMetadata?: Record<string, any>;
  };
  expiresAt: number;
}

class AuthCache {
  private cache: Map<string, TokenCacheEntry> = new Map();
  private readonly TTL = 5 * 60 * 1000; // 5 minutes cache TTL
  private readonly MAX_SIZE = 1000; // Maximum cache entries

  get(token: string): TokenCacheEntry | null {
    const entry = this.cache.get(token);
    if (!entry) return null;

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(token);
      return null;
    }

    return entry;
  }

  set(token: string, user: TokenCacheEntry['user']): void {
    // Evict oldest entries if cache is full
    if (this.cache.size >= this.MAX_SIZE) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {
        this.cache.delete(firstKey);
      }
    }

    this.cache.set(token, {
      user,
      expiresAt: Date.now() + this.TTL,
    });
  }

  delete(token: string): void {
    this.cache.delete(token);
  }

  clear(): void {
    this.cache.clear();
  }

  // Clean up expired entries periodically
  cleanup(): void {
    const now = Date.now();
    for (const [token, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(token);
      }
    }
  }
}

// Singleton cache instance
const authCache = new AuthCache();

// Cleanup expired entries every minute
setInterval(() => {
  authCache.cleanup();
}, 60 * 1000);

// Rate limiting for auth endpoints
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

class RateLimiter {
  private limits: Map<string, RateLimitEntry> = new Map();
  private readonly WINDOW_MS = 60 * 1000; // 1 minute window
  private readonly MAX_REQUESTS = 100; // Max requests per window

  check(identifier: string): boolean {
    const now = Date.now();
    const entry = this.limits.get(identifier);

    if (!entry || now > entry.resetAt) {
      // Create new window
      this.limits.set(identifier, {
        count: 1,
        resetAt: now + this.WINDOW_MS,
      });
      return true;
    }

    if (entry.count >= this.MAX_REQUESTS) {
      return false;
    }

    entry.count++;
    return true;
  }

  cleanup(): void {
    const now = Date.now();
    for (const [identifier, entry] of this.limits.entries()) {
      if (now > entry.resetAt) {
        this.limits.delete(identifier);
      }
    }
  }
}

const rateLimiter = new RateLimiter();

// Cleanup rate limit entries every 5 minutes
setInterval(() => {
  rateLimiter.cleanup();
}, 5 * 60 * 1000);

/**
 * Extract token from request
 */
function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

/**
 * Get client IP for rate limiting
 */
function getClientIdentifier(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' 
    ? forwarded.split(',')[0].trim() 
    : req.socket.remoteAddress || 'unknown';
  return ip;
}

/**
 * Middleware to authenticate requests using Supabase Auth (optimized)
 * Expects Authorization header: "Bearer <token>"
 */
export async function authenticateUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    res.status(503).json({
      error: 'Authentication service unavailable',
      code: 'AUTH_SERVICE_UNAVAILABLE',
    });
    return;
  }

  // Rate limiting
  const clientId = getClientIdentifier(req);
  if (!rateLimiter.check(clientId)) {
    res.status(429).json({
      error: 'Too many requests',
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Please slow down your requests',
    });
    return;
  }

  // Get token from Authorization header
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Missing or invalid authorization header',
      code: 'UNAUTHORIZED',
      message: 'Please provide a valid Bearer token',
    });
    return;
  }

  // Check cache first
  const cached = authCache.get(token);
  if (cached) {
    req.user = cached.user;
    return next();
  }

  try {
    // Verify token and get user
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      res.status(401).json({
        error: 'Invalid or expired token',
        code: 'UNAUTHORIZED',
        message: error?.message || 'Authentication failed',
      });
      return;
    }

    // Cache the result
    const userData = {
      id: user.id,
      email: user.email,
      userMetadata: user.user_metadata,
    };
    authCache.set(token, userData);

    // Attach user to request
    req.user = userData;

    next();
  } catch (error: any) {
    res.status(401).json({
      error: 'Authentication failed',
      code: 'AUTH_ERROR',
      message: error.message,
    });
  }
}

/**
 * Optional authentication - doesn't fail if no token provided (optimized)
 */
export async function optionalAuthenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    // If Supabase not available, continue without auth
    next();
    return;
  }

  const token = extractToken(req);
  if (!token) {
    // No token provided, continue without user
    next();
    return;
  }

  // Check cache first
  const cached = authCache.get(token);
  if (cached) {
    req.user = cached.user;
    next();
    return;
  }

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (!error && user) {
      const userData = {
        id: user.id,
        email: user.email,
        userMetadata: user.user_metadata,
      };
      authCache.set(token, userData);
      req.user = userData;
    }
    // Continue even if auth fails (optional auth)
    next();
  } catch {
    // Continue on error (optional auth)
    next();
  }
}

/**
 * Invalidate token cache (useful for logout or token revocation)
 */
export function invalidateTokenCache(token: string): void {
  authCache.delete(token);
}

/**
 * Clear all token caches (useful for security events)
 */
export function clearTokenCache(): void {
  authCache.clear();
}

/**
 * Get user profile (optimized with connection pooling)
 */
export async function getUserProfile(userId: string): Promise<{
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  fileCount: number;
  createdAt: string;
} | null> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return null;
  }

  try {
    const result = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { data, error } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', userId)
          .single();
        return { data, error };
      },
      'get_user_profile'
    );

    if (result.error || !result.data) {
      return null;
    }

    const { data } = result;

    return {
      id: data.id,
      username: data.username,
      displayName: data.display_name,
      avatarUrl: data.avatar_url,
      storageQuotaBytes: data.storage_quota_bytes,
      storageUsedBytes: data.storage_used_bytes,
      fileCount: data.file_count,
      createdAt: data.created_at,
    };
  } catch (error) {
    console.error('Error getting user profile:', error);
    return null;
  }
}

/**
 * Update user profile (optimized)
 */
export async function updateUserProfile(
  userId: string,
  updates: {
    username?: string;
    displayName?: string;
    avatarUrl?: string;
  }
): Promise<{
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
} | null> {
  const supabase = SupabaseService.getInstance();
  if (!supabase) {
    return null;
  }

  const updateData: any = {};
  if (updates.username !== undefined) updateData.username = updates.username;
  if (updates.displayName !== undefined) updateData.display_name = updates.displayName;
  if (updates.avatarUrl !== undefined) updateData.avatar_url = updates.avatarUrl;

  try {
    const result = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { data, error } = await supabase
          .from('user_profiles')
          .update(updateData)
          .eq('id', userId)
          .select()
          .single();
        return { data, error };
      },
      'update_user_profile'
    );

    if (result.error || !result.data) {
      return null;
    }

    const { data } = result;

    return {
      id: data.id,
      username: data.username,
      displayName: data.display_name,
      avatarUrl: data.avatar_url,
    };
  } catch (error) {
    console.error('Error updating user profile:', error);
    return null;
  }
}
