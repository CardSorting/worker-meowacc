/**
 * Authentication Service
 * 
 * Handles Supabase Auth authentication and user management.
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

/**
 * Middleware to authenticate requests using Supabase Auth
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

  // Get token from Authorization header
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Missing or invalid authorization header',
      code: 'UNAUTHORIZED',
      message: 'Please provide a valid Bearer token',
    });
    return;
  }

  const token = authHeader.substring(7); // Remove "Bearer " prefix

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

    // Attach user to request
    req.user = {
      id: user.id,
      email: user.email,
      userMetadata: user.user_metadata,
    };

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
 * Optional authentication - doesn't fail if no token provided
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

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // No token provided, continue without user
    next();
    return;
  }

  const token = authHeader.substring(7);

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (!error && user) {
      req.user = {
        id: user.id,
        email: user.email,
        userMetadata: user.user_metadata,
      };
    }
    // Continue even if auth fails (optional auth)
    next();
  } catch {
    // Continue on error (optional auth)
    next();
  }
}

/**
 * Get user profile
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

  const { data, error } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return null;
  }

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
}

/**
 * Update user profile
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

  const { data, error } = await supabase
    .from('user_profiles')
    .update(updateData)
    .eq('id', userId)
    .select()
    .single();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    username: data.username,
    displayName: data.display_name,
    avatarUrl: data.avatar_url,
  };
}

