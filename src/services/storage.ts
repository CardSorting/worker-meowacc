/**
 * Supabase Storage Service
 * 
 * Replaces Backblaze B2 for file storage.
 * Uses Supabase Storage buckets with automatic user-based organization.
 */

import { SupabaseService } from './supabase.js';
import { cacheService } from './cache.js';

export interface FileUploadResult {
  fileId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  contentType: string;
  publicUrl: string;
  uploadTimestamp: string;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: 'uploading' | 'processing' | 'complete';
}

export interface StorageQuota {
  quotaBytes: number;
  usedBytes: number;
  availableBytes: number;
  fileCount: number;
  usagePercent: number;
}

class StorageService {
  private static readonly DEFAULT_BUCKET = 'archive';
  private static readonly MAX_FILE_SIZE = 10485760; // 10MB default

  /**
   * Upload file to Supabase Storage with retry logic and better error handling
   */
  static async uploadFile(
    userId: string,
    file: Express.Multer.File,
    metadata?: {
      timestamp?: string;
      clientVersion?: string;
      tags?: string;
      originalName?: string;
    },
    options?: {
      maxRetries?: number;
      retryDelay?: number;
    }
  ): Promise<FileUploadResult> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    const maxRetries = options?.maxRetries ?? 3;
    const retryDelay = options?.retryDelay ?? 1000;

    // Check storage quota before upload
    const hasQuota = await StorageService.checkStorageQuota(userId, file.size);
    if (!hasQuota) {
      throw new Error('Storage quota exceeded');
    }

    // Generate unique file path
    const datePrefix = new Date().toISOString().split('T')[0];
    const fileExtension = file.originalname?.split('.').pop()?.toLowerCase() || 'png';
    const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExtension}`;
    const filePath = `${userId}/${datePrefix}/${uniqueFileName}`;

    // Upload to Supabase Storage with retry logic
    let lastError: any = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const { data: uploadData, error: uploadError } = await SupabaseService.executeWithCircuitBreaker(
          async () => {
            return await supabase.storage
              .from(StorageService.DEFAULT_BUCKET)
              .upload(filePath, file.buffer, {
                contentType: file.mimetype || 'application/octet-stream',
                upsert: false,
                cacheControl: '3600', // Cache for 1 hour
                metadata: {
                  originalName: metadata?.originalName || file.originalname || 'upload',
                  timestamp: metadata?.timestamp || new Date().toISOString(),
                  clientVersion: metadata?.clientVersion || 'unknown',
                  tags: metadata?.tags || 'meowacc',
                },
              });
          },
          'uploadFile'
        );

        if (uploadError) {
          // Check if it's a retryable error
          const errorWithStatus = uploadError as any;
          const isRetryable = 
            uploadError.message?.includes('network') ||
            uploadError.message?.includes('timeout') ||
            errorWithStatus.statusCode === 429 || // Rate limit
            errorWithStatus.statusCode === 503 || // Service unavailable
            errorWithStatus.statusCode === 502;   // Bad gateway

          if (isRetryable && attempt < maxRetries) {
            lastError = uploadError;
            await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
            continue;
          }
          throw uploadError;
        }

        // Upload successful
        break;
      } catch (error: any) {
        lastError = error;
        if (attempt < maxRetries && this.isRetryableError(error)) {
          await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
          continue;
        }
        throw new Error(`Storage upload failed after ${attempt + 1} attempts: ${error.message || error}`);
      }
    }

    if (lastError) {
      throw new Error(`Storage upload failed: ${lastError.message || lastError}`);
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from(StorageService.DEFAULT_BUCKET)
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // Record file in database
    const { data: fileRecord, error: dbError } = await supabase
      .from('user_files')
      .insert({
        user_id: userId,
        file_name: file.originalname || uniqueFileName,
        file_path: filePath,
        file_size: file.size,
        content_type: file.mimetype || 'application/octet-stream',
        storage_bucket: StorageService.DEFAULT_BUCKET,
        public_url: publicUrl,
        metadata: {
          timestamp: metadata?.timestamp || new Date().toISOString(),
          clientVersion: metadata?.clientVersion,
          tags: metadata?.tags,
        },
      })
      .select()
      .single();

    if (dbError) {
      // If database insert fails, try to delete the uploaded file
      await supabase.storage
        .from(StorageService.DEFAULT_BUCKET)
        .remove([filePath])
        .catch(() => {
          // Ignore cleanup errors
        });
      throw new Error(`Failed to record file: ${dbError.message}`);
    }

    return {
      fileId: fileRecord.id,
      fileName: fileRecord.file_name,
      filePath: fileRecord.file_path,
      fileSize: fileRecord.file_size,
      contentType: fileRecord.content_type,
      publicUrl: fileRecord.public_url || publicUrl,
      uploadTimestamp: fileRecord.created_at,
    };
  }

  /**
   * Delete file from Supabase Storage
   */
  static async deleteFile(userId: string, fileId: string): Promise<void> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    // Get file record
    const { data: fileRecord, error: fetchError } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('user_files')
          .select('file_path, storage_bucket')
          .eq('id', fileId)
          .eq('user_id', userId)
          .single();
      },
      'getFileForDelete'
    );

    if (fetchError || !fileRecord) {
      throw new Error('File not found or access denied');
    }

    // Delete from storage with retry
    let lastStorageError: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error: storageError } = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          return await supabase.storage
            .from(fileRecord.storage_bucket)
            .remove([fileRecord.file_path]);
        },
        'deleteStorageFile'
      );

      if (!storageError) {
        lastStorageError = null;
        break;
      }

      lastStorageError = storageError;
      if (this.isRetryableError(storageError) && attempt < 2) {
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        continue;
      }
    }

    if (lastStorageError) {
      throw new Error(`Storage deletion failed: ${lastStorageError.message}`);
    }

    // Delete from database (trigger will update user stats)
    const { error: dbError } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('user_files')
          .delete()
          .eq('id', fileId)
          .eq('user_id', userId);
      },
      'deleteFileRecord'
    );

    if (dbError) {
      throw new Error(`Database deletion failed: ${dbError.message}`);
    }

    // Invalidate cache
    cacheService.delete(`file:${userId}:${fileId}`);
  }

  /**
   * Get user's files
   */
  static async getUserFiles(
    userId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<Array<{
    id: string;
    fileName: string;
    filePath: string;
    fileSize: number;
    contentType: string;
    publicUrl: string;
    createdAt: string;
    metadata: any;
  }>> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    const { data, error } = await supabase
      .from('user_files')
      .select('id, file_name, file_path, file_size, content_type, public_url, created_at, metadata')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new Error(`Failed to fetch files: ${error.message}`);
    }

    return (data || []).map((file: any) => ({
      id: file.id,
      fileName: file.file_name,
      filePath: file.file_path,
      fileSize: file.file_size,
      contentType: file.content_type,
      publicUrl: file.public_url || '',
      createdAt: file.created_at,
      metadata: file.metadata || {},
    }));
  }

  /**
   * Get user storage quota (with caching)
   */
  static async getUserStorageQuota(userId: string): Promise<StorageQuota> {
    const cacheKey = `storage_quota:${userId}`;
    
    // Try cache first (short TTL since quotas change frequently)
    const cached = cacheService.get<StorageQuota>(cacheKey);
    if (cached) {
      return cached;
    }

    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase.rpc('get_user_storage_quota', {
          p_user_id: userId,
        });
      },
      'getStorageQuota'
    );

    if (error) {
      throw new Error(`Failed to get storage quota: ${error.message}`);
    }

    if (!data || data.error) {
      throw new Error(data?.error || 'User profile not found');
    }

    const quota: StorageQuota = {
      quotaBytes: data.quota_bytes,
      usedBytes: data.used_bytes,
      availableBytes: data.available_bytes,
      fileCount: data.file_count,
      usagePercent: data.usage_percent,
    };

    // Cache for 1 minute (quotas change when files are uploaded/deleted)
    cacheService.set(cacheKey, quota, 60000);
    
    return quota;
  }

  /**
   * Check if user has enough storage quota
   */
  static async checkStorageQuota(userId: string, fileSize: number): Promise<boolean> {
    const quota = await StorageService.getUserStorageQuota(userId);
    return quota.availableBytes >= fileSize;
  }

  /**
   * Get file by ID with caching
   */
  static async getFile(userId: string, fileId: string): Promise<{
    id: string;
    fileName: string;
    filePath: string;
    fileSize: number;
    contentType: string;
    publicUrl: string;
    createdAt: string;
    metadata: any;
  } | null> {
    const cacheKey = `file:${userId}:${fileId}`;
    
    // Try cache first
    const cached = cacheService.get<{
      id: string;
      fileName: string;
      filePath: string;
      fileSize: number;
      contentType: string;
      publicUrl: string;
      createdAt: string;
      metadata: any;
    }>(cacheKey);
    
    if (cached) {
      return cached;
    }

    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase
          .from('user_files')
          .select('id, file_name, file_path, file_size, content_type, public_url, created_at, metadata')
          .eq('id', fileId)
          .eq('user_id', userId)
          .single();
      },
      'getFile'
    );

    if (error || !data) {
      return null;
    }

    const result = {
      id: data.id,
      fileName: data.file_name,
      filePath: data.file_path,
      fileSize: data.file_size,
      contentType: data.content_type,
      publicUrl: data.public_url || '',
      createdAt: data.created_at,
      metadata: data.metadata || {},
    };

    // Cache for 5 minutes
    cacheService.set(cacheKey, result, 300000);
    
    return result;
  }

  /**
   * Get signed URL for private file access
   */
  static async getSignedUrl(
    userId: string,
    fileId: string,
    expiresIn: number = 3600
  ): Promise<string> {
    const supabase = SupabaseService.getInstance();
    if (!supabase) {
      throw new Error('Supabase client not initialized');
    }

    // Get file path
    const file = await StorageService.getFile(userId, fileId);
    if (!file) {
      throw new Error('File not found or access denied');
    }

    // Get signed URL with circuit breaker
    const { data, error } = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        return await supabase.storage
          .from(StorageService.DEFAULT_BUCKET)
          .createSignedUrl(file.filePath, expiresIn);
      },
      'getSignedUrl'
    );

    if (error || !data) {
      throw new Error(`Failed to create signed URL: ${error?.message || 'Unknown error'}`);
    }

    return data.signedUrl;
  }

  /**
   * Check if error is retryable
   */
  private static isRetryableError(error: any): boolean {
    if (!error) return false;

    // Network errors
    if (
      error.message?.includes('network') ||
      error.message?.includes('timeout') ||
      error.message?.includes('ECONNRESET') ||
      error.message?.includes('ETIMEDOUT') ||
      error.message?.includes('ECONNREFUSED')
    ) {
      return true;
    }

    // HTTP status codes that are retryable
    const statusCode = (error as any).statusCode;
    if (
      statusCode === 429 || // Rate limit
      statusCode === 503 || // Service unavailable
      statusCode === 502 || // Bad gateway
      statusCode === 504    // Gateway timeout
    ) {
      return true;
    }

    return false;
  }
}

export { StorageService };

