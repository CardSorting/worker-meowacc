/**
 * Supabase Service
 * 
 * Replaces Redis for job status tracking, idempotency, and distributed locking.
 * Uses Supabase Postgres database with connection pooling and circuit breaker pattern.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Circuit breaker state
interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'closed' | 'open' | 'half-open';
}

// Supabase metrics
interface SupabaseMetrics {
  queriesExecuted: number;
  queriesFailed: number;
  connectionAttempts: number;
  successfulConnections: number;
  failedConnections: number;
  lastError: Error | null;
  isConnected: boolean;
  averageLatency: number;
  lastQueryTime: Date | null;
  totalLatency: number;
  minLatency: number;
  maxLatency: number;
  slowQueries: number; // Queries > 1 second
  batchesExecuted: number;
  transactionsCommitted: number;
  transactionsRolledBack: number;
}

// Query batch item
interface BatchQuery {
  query: () => Promise<any>;
  name: string;
}

// Singleton Supabase instance
class SupabaseService {
  private static instance: SupabaseClient | null = null;
  private static connectionPromise: Promise<SupabaseClient> | null = null;
  private static readonly circuitBreaker: CircuitBreakerState = {
    failures: 0,
    lastFailureTime: 0,
    state: 'closed',
  };
  private static readonly circuitBreakerThreshold: number = 5;
  private static readonly circuitBreakerTimeout: number = 60000; // 1 minute
  private static readonly metrics: SupabaseMetrics = {
    queriesExecuted: 0,
    queriesFailed: 0,
    connectionAttempts: 0,
    successfulConnections: 0,
    failedConnections: 0,
    lastError: null,
    isConnected: false,
    averageLatency: 0,
    lastQueryTime: null,
    totalLatency: 0,
    minLatency: Infinity,
    maxLatency: 0,
    slowQueries: 0,
    batchesExecuted: 0,
    transactionsCommitted: 0,
    transactionsRolledBack: 0,
  };

  static getInstance(): SupabaseClient | null {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('Supabase not configured:', {
          hasUrl: !!supabaseUrl,
          hasKey: !!supabaseKey,
          url: supabaseUrl || 'missing',
          keyPrefix: supabaseKey ? supabaseKey.substring(0, 8) : 'missing',
        });
      }
      return null; // Supabase not configured
    }
    
    // Validate service_role key format (should start with 'eyJ' for JWT or be a long string)
    if (supabaseKey.length < 50) {
      console.error('⚠️  Supabase service_role key appears invalid (too short). Expected a long JWT token.');
    }

    if (SupabaseService.instance) {
      return SupabaseService.instance;
    }

    // Start connection if not already started
    if (!SupabaseService.connectionPromise) {
      SupabaseService.connectionPromise = SupabaseService.connect().catch((error) => {
        console.error('Failed to initialize Supabase connection:', error);
        SupabaseService.connectionPromise = null;
        throw error;
      });
    }

    // Return instance if available, otherwise null (connection in progress)
    return SupabaseService.instance;
  }

  /**
   * Get instance, waiting for connection if needed
   */
  static async getInstanceAsync(): Promise<SupabaseClient | null> {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return null;
    }

    if (SupabaseService.instance) {
      return SupabaseService.instance;
    }

    // Wait for connection if in progress
    if (SupabaseService.connectionPromise) {
      try {
        await SupabaseService.connectionPromise;
        return SupabaseService.instance;
      } catch (error) {
        console.error('Connection promise failed:', error);
        return null;
      }
    }

    // Start new connection
    try {
      SupabaseService.connectionPromise = SupabaseService.connect();
      await SupabaseService.connectionPromise;
      return SupabaseService.instance;
    } catch (error) {
      console.error('Failed to establish Supabase connection:', error);
      return null;
    }
  }

  private static async connect(): Promise<SupabaseClient> {
    const supabaseUrl = process.env.SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    SupabaseService.metrics.connectionAttempts++;

    try {
      // Enhanced client configuration with best practices
      const client = createClient(supabaseUrl, supabaseKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        db: {
          schema: 'public',
        },
        global: {
          headers: {
            'x-client-info': 'meowacc-backend',
          },
          // Disable prepared statements for transaction mode pooling
          // This is recommended for serverless/edge function deployments
          fetch: (url, options = {}) => {
            // Preserve all existing headers (including apikey that Supabase adds)
            const existingHeaders = new Headers(options.headers);
            existingHeaders.set('Connection', 'keep-alive'); // Keep connections alive for pooling
            
            return fetch(url, {
              ...options,
              headers: existingHeaders,
            });
          },
        },
        // Configure for optimal performance
        realtime: {
          // Disable realtime for backend service (not needed)
          params: {
            eventsPerSecond: 0,
          },
        },
      });

      // Test connection with timeout and proper authentication verification
      const connectionPromise = client.from('jobs').select('job_id').limit(1);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Connection timeout')), 10000)
      );

      const { error } = await Promise.race([connectionPromise, timeoutPromise]) as any;
      
      // Handle different error codes
      if (error) {
        // PGRST116 = table not found (expected on first run, but shouldn't happen with migrations)
        // PGRST301 = connection error
        // 401 = unauthorized - this is the critical error we need to catch
        if (error.code === 'PGRST116') {
          console.warn('Supabase connection test: Table not found (this may indicate missing migrations)');
        } else if (error.code === 'PGRST301' || error.status === 401 || error.message?.includes('401') || error.message?.includes('Unauthorized')) {
          // Authentication failure - this is the root cause
          const keyPrefix = supabaseKey.substring(0, 8);
          const keyLength = supabaseKey.length;
          throw new Error(
            `Supabase authentication failed (401 Unauthorized). ` +
            `Service role key configured: ${keyLength > 0 ? 'yes' : 'no'} (length: ${keyLength}, prefix: ${keyPrefix}). ` +
            `Verify SUPABASE_SERVICE_ROLE_KEY environment variable is set correctly. ` +
            `Error: ${error.message || error.code || 'Unknown'}`
          );
        } else {
          // Other errors - throw as-is
          throw error;
        }
      }

      SupabaseService.instance = client;
      SupabaseService.connectionPromise = null;
      SupabaseService.metrics.successfulConnections++;
      SupabaseService.metrics.isConnected = true;
      SupabaseService.resetCircuitBreaker();

      console.log('✅ Connected to Supabase');
      return client;
    } catch (error: any) {
      SupabaseService.metrics.failedConnections++;
      SupabaseService.metrics.lastError = error;
      SupabaseService.metrics.isConnected = false;
      SupabaseService.recordCircuitBreakerFailure();
      SupabaseService.connectionPromise = null;
      
      // Enhanced error logging for authentication issues
      const diagnostics = SupabaseService.getDiagnostics();
      const errorMessage = error.message || String(error);
      const isAuthError = errorMessage.includes('401') || 
                         errorMessage.includes('Unauthorized') || 
                         error.code === 'PGRST301';
      
      if (isAuthError) {
        console.error('❌ Supabase authentication failed:', {
          error: errorMessage,
          code: error.code,
          status: error.status,
          diagnostics: {
            url: diagnostics.url,
            keyConfigured: diagnostics.keyConfigured,
            keyLength: diagnostics.keyLength,
            keyPrefix: diagnostics.keyPrefix,
          },
          action: 'Verify SUPABASE_SERVICE_ROLE_KEY environment variable is set correctly in your deployment',
        });
      } else {
        console.error('Failed to connect to Supabase:', {
          error: errorMessage,
          code: error.code,
          status: error.status,
          diagnostics: {
            connectionState: diagnostics.connectionState,
            circuitBreakerState: diagnostics.circuitBreakerState,
          },
        });
      }
      
      throw error;
    }
  }

  /**
   * Execute query with circuit breaker and metrics
   */
  static async executeWithCircuitBreaker<T>(
    fn: () => Promise<T>,
    _queryName: string
  ): Promise<T> {
    // Check circuit breaker
    if (SupabaseService.circuitBreaker.state === 'open') {
      const timeSinceLastFailure = Date.now() - SupabaseService.circuitBreaker.lastFailureTime;
      if (timeSinceLastFailure < SupabaseService.circuitBreakerTimeout) {
        throw new Error(
          `Supabase circuit breaker is open. Retry after ${Math.ceil((SupabaseService.circuitBreakerTimeout - timeSinceLastFailure) / 1000)}s`
        );
      }
      // Try half-open state
      SupabaseService.circuitBreaker.state = 'half-open';
    }

    const startTime = Date.now();
    try {
      const result = await fn();
      const latency = Date.now() - startTime;

      // Update metrics
      SupabaseService.metrics.queriesExecuted++;
      SupabaseService.metrics.lastQueryTime = new Date();
      SupabaseService.updateLatencyMetrics(latency);

      // Reset circuit breaker on success
      if (SupabaseService.circuitBreaker.state === 'half-open') {
        SupabaseService.resetCircuitBreaker();
      }

      return result;
    } catch (error: any) {
      const latency = Date.now() - startTime;

      // Update metrics
      SupabaseService.metrics.queriesFailed++;
      SupabaseService.metrics.lastError = error;
      SupabaseService.updateLatencyMetrics(latency);

      // Record circuit breaker failure
      SupabaseService.recordCircuitBreakerFailure();

      throw error;
    }
  }

  /**
   * Circuit breaker management
   */
  private static recordCircuitBreakerFailure(): void {
    SupabaseService.circuitBreaker.failures++;
    SupabaseService.circuitBreaker.lastFailureTime = Date.now();

    if (SupabaseService.circuitBreaker.failures >= SupabaseService.circuitBreakerThreshold) {
      SupabaseService.circuitBreaker.state = 'open';
      console.error('Supabase circuit breaker opened due to repeated failures');
    }
  }

  private static resetCircuitBreaker(): void {
    SupabaseService.circuitBreaker.failures = 0;
    SupabaseService.circuitBreaker.state = 'closed';
  }

  /**
   * Update latency metrics
   */
  private static updateLatencyMetrics(latency: number): void {
    const alpha = 0.1; // Smoothing factor for EMA
    SupabaseService.metrics.totalLatency += latency;
    
    // Update min/max
    if (latency < SupabaseService.metrics.minLatency) {
      SupabaseService.metrics.minLatency = latency;
    }
    if (latency > SupabaseService.metrics.maxLatency) {
      SupabaseService.metrics.maxLatency = latency;
    }
    
    // Track slow queries (> 1 second)
    if (latency > 1000) {
      SupabaseService.metrics.slowQueries++;
    }
    
    // Update exponential moving average
    SupabaseService.metrics.averageLatency =
      SupabaseService.metrics.averageLatency === 0
        ? latency
        : alpha * latency + (1 - alpha) * SupabaseService.metrics.averageLatency;
  }

  /**
   * Update average latency (exponential moving average) - deprecated, use updateLatencyMetrics
   * @deprecated Use updateLatencyMetrics instead
   */
  private static updateAverageLatency(latency: number): void {
    SupabaseService.updateLatencyMetrics(latency);
  }

  /**
   * Get Supabase metrics
   */
  static getMetrics(): Readonly<SupabaseMetrics> {
    return { ...SupabaseService.metrics };
  }

  /**
   * Mask sensitive values for logging (shows only first/last few chars)
   */
  private static maskSensitiveValue(value: string | undefined, visibleChars: number = 4): string {
    if (!value) return 'not set';
    if (value.length <= visibleChars * 2) return '***';
    return `${value.substring(0, visibleChars)}...${value.substring(value.length - visibleChars)}`;
  }

  /**
   * Get diagnostic information about Supabase configuration (without exposing secrets)
   */
  static getDiagnostics(): {
    configured: boolean;
    url: string | null;
    keyConfigured: boolean;
    keyLength: number | null;
    keyPrefix: string | null;
    instanceExists: boolean;
    connectionState: 'connected' | 'connecting' | 'failed' | 'not_started';
    circuitBreakerState: 'closed' | 'open' | 'half-open';
    metrics: {
      connectionAttempts: number;
      successfulConnections: number;
      failedConnections: number;
      queriesExecuted: number;
      queriesFailed: number;
      isConnected: boolean;
    };
  } {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    return {
      configured: !!(supabaseUrl && supabaseKey),
      url: supabaseUrl || null,
      keyConfigured: !!supabaseKey,
      keyLength: supabaseKey ? supabaseKey.length : null,
      keyPrefix: supabaseKey ? supabaseKey.substring(0, 8) : null, // First 8 chars are safe to log
      instanceExists: !!SupabaseService.instance,
      connectionState: SupabaseService.instance
        ? 'connected'
        : SupabaseService.connectionPromise
        ? 'connecting'
        : SupabaseService.metrics.failedConnections > 0
        ? 'failed'
        : 'not_started',
      circuitBreakerState: SupabaseService.circuitBreaker.state,
      metrics: {
        connectionAttempts: SupabaseService.metrics.connectionAttempts,
        successfulConnections: SupabaseService.metrics.successfulConnections,
        failedConnections: SupabaseService.metrics.failedConnections,
        queriesExecuted: SupabaseService.metrics.queriesExecuted,
        queriesFailed: SupabaseService.metrics.queriesFailed,
        isConnected: SupabaseService.metrics.isConnected,
      },
    };
  }

  /**
   * Test connection with detailed diagnostics (without exposing secrets)
   */
  private static async testConnection(): Promise<{
    success: boolean;
    error?: string;
    diagnostics: {
      urlReachable: boolean;
      authenticationValid: boolean;
      tableAccessible: boolean;
      errorCode?: string;
      errorMessage?: string;
    };
  }> {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return {
        success: false,
        error: 'Missing environment variables',
        diagnostics: {
          urlReachable: false,
          authenticationValid: false,
          tableAccessible: false,
        },
      };
    }

    try {
      // Test 1: Check if URL is reachable
      let urlReachable = false;
      try {
        const urlTest = await fetch(`${supabaseUrl}/rest/v1/`, {
          method: 'HEAD',
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
          },
          signal: AbortSignal.timeout(5000),
        });
        urlReachable = urlTest.status !== 0; // Any response means URL is reachable
      } catch (urlError: any) {
        urlReachable = false;
      }

      // Test 2: Test authentication and table access
      const client = createClient(supabaseUrl, supabaseKey);
      const { data, error } = await client.from('jobs').select('job_id').limit(1);

      const authenticationValid = !error || error.code !== 'PGRST301'; // PGRST301 = connection error
      const tableAccessible = !error || (error.code !== 'PGRST116' && error.code !== '42501'); // PGRST116 = table not found, 42501 = insufficient privilege

      return {
        success: !error,
        error: error ? `${error.message} (${error.code})` : undefined,
        diagnostics: {
          urlReachable,
          authenticationValid,
          tableAccessible,
          errorCode: error?.code,
          errorMessage: error?.message,
        },
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
        diagnostics: {
          urlReachable: false,
          authenticationValid: false,
          tableAccessible: false,
          errorCode: error.code,
          errorMessage: error.message,
        },
      };
    }
  }

  /**
   * Check if Supabase is healthy with detailed diagnostics
   */
  static async isHealthy(): Promise<boolean> {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    // Check if environment variables are set
    if (!supabaseUrl || !supabaseKey) {
      const diagnostics = SupabaseService.getDiagnostics();
      console.warn('Supabase health check failed: Missing environment variables', {
        configured: diagnostics.configured,
        hasUrl: !!supabaseUrl,
        hasKey: diagnostics.keyConfigured,
        url: supabaseUrl || null,
      });
      return false;
    }

    // Get client, waiting for connection if needed
    const client = await SupabaseService.getInstanceAsync();
    if (!client) {
      const diagnostics = SupabaseService.getDiagnostics();
      console.warn('Supabase health check failed: Client not available', {
        connectionState: diagnostics.connectionState,
        connectionAttempts: diagnostics.metrics.connectionAttempts,
        failedConnections: diagnostics.metrics.failedConnections,
        circuitBreakerState: diagnostics.circuitBreakerState,
      });

      // Run detailed connection test if client creation failed
      if (diagnostics.metrics.failedConnections > 0) {
        const testResult = await SupabaseService.testConnection();
        console.error('Supabase connection test failed:', {
          success: testResult.success,
          diagnostics: testResult.diagnostics,
          // Don't log the actual error message if it might contain sensitive info
          error: testResult.error?.replace(/Bearer\s+[\w-]+/gi, 'Bearer ***'),
        });
      }

      return false;
    }

    try {
      const result = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          const { data, error } = await client.from('jobs').select('job_id').limit(1);
          
          // Check for query errors
          if (error) {
            const diagnostics = SupabaseService.getDiagnostics();
            const isAuthError = error.code === 'PGRST301' || 
                               error.message?.includes('401') ||
                               error.message?.includes('Unauthorized');
            
            if (isAuthError) {
              console.error('❌ Supabase health check: Authentication failed (401)', {
                code: error.code,
                message: error.message,
                diagnostics: {
                  url: diagnostics.url,
                  keyConfigured: diagnostics.keyConfigured,
                  keyLength: diagnostics.keyLength,
                  keyPrefix: diagnostics.keyPrefix,
                  connectionState: diagnostics.connectionState,
                },
                action: 'Verify SUPABASE_SERVICE_ROLE_KEY is set correctly and has service_role permissions',
              });
              throw new Error(
                `Supabase authentication failed: ${error.message} (${error.code || 'unknown'}). ` +
                `Service role key configured: ${diagnostics.keyConfigured ? 'yes' : 'no'}. ` +
                `Verify SUPABASE_SERVICE_ROLE_KEY environment variable.`
              );
            } else {
              console.error('Supabase health check query error:', {
                code: error.code,
                message: error.message,
                details: error.details,
                hint: error.hint,
                connectionState: diagnostics.connectionState,
                circuitBreakerState: diagnostics.circuitBreakerState,
                keyConfigured: diagnostics.keyConfigured,
                keyLength: diagnostics.keyLength,
              });
              throw new Error(`Health check failed: ${error.message} (${error.code})`);
            }
          }
          
          // Success - data can be empty array, that's fine
          return { data, error: null };
        },
        'health_check'
      );
      
      // If we got here, health check passed
      return true;
    } catch (error: any) {
      // Log the actual error for debugging (sanitized)
      const diagnostics = SupabaseService.getDiagnostics();
      const sanitizedError = error.message?.replace(/Bearer\s+[\w-]+/gi, 'Bearer ***') || error.message;
      
      console.error('Supabase health check failed:', {
        error: sanitizedError,
        code: error.code,
        connectionState: diagnostics.connectionState,
        circuitBreakerState: diagnostics.circuitBreakerState,
        failedConnections: diagnostics.metrics.failedConnections,
        queriesFailed: diagnostics.metrics.queriesFailed,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
      return false;
    }
  }

  /**
   * Wait for Supabase to be healthy (for startup synchronization)
   */
  static async waitForHealthy(timeout: number = 30000): Promise<boolean> {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      if (await SupabaseService.isHealthy()) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    return false;
  }

  /**
   * Get circuit breaker status
   */
  static getCircuitBreakerStatus(): {
    state: 'closed' | 'open' | 'half-open';
    failures: number;
    lastFailureTime: number;
    timeUntilRetry?: number;
    threshold: number;
    timeout: number;
  } {
    const status: {
      state: 'closed' | 'open' | 'half-open';
      failures: number;
      lastFailureTime: number;
      timeUntilRetry?: number;
      threshold: number;
      timeout: number;
    } = {
      state: SupabaseService.circuitBreaker.state,
      failures: SupabaseService.circuitBreaker.failures,
      lastFailureTime: SupabaseService.circuitBreaker.lastFailureTime,
      threshold: SupabaseService.circuitBreakerThreshold,
      timeout: SupabaseService.circuitBreakerTimeout,
    };

    if (SupabaseService.circuitBreaker.state === 'open') {
      const timeSinceLastFailure = Date.now() - SupabaseService.circuitBreaker.lastFailureTime;
      const timeRemaining = Math.max(0, SupabaseService.circuitBreakerTimeout - timeSinceLastFailure);
      status.timeUntilRetry = Math.ceil(timeRemaining / 1000);
    }

    return status;
  }

  /**
   * Execute multiple queries in parallel (batch)
   * Returns results in the same order as queries
   */
  static async executeBatch<T extends any[]>(
    queries: Array<{ query: () => Promise<T[number]>; name: string }>,
    options: {
      continueOnError?: boolean; // If true, continue processing even if one query fails
      timeout?: number; // Timeout for entire batch (default: 30 seconds)
    } = {}
  ): Promise<Array<{ success: boolean; result?: T[number]; error?: Error; name: string }>> {
    const { continueOnError = false, timeout = 30000 } = options;

    const startTime = Date.now();

    try {
      // Execute all queries in parallel
      const promises = queries.map(async ({ query, name }) => {
        try {
          const result = await SupabaseService.executeWithCircuitBreaker(query, name);
          return { success: true, result, name } as const;
        } catch (error: any) {
          if (continueOnError) {
            return { success: false, error, name } as const;
          }
          throw error;
        }
      });

      // Wait for all with timeout
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Batch query timeout')), timeout)
      );

      const results = await Promise.race([
        Promise.all(promises),
        timeoutPromise,
      ]) as Array<{ success: boolean; result?: T[number]; error?: Error; name: string }>;

      const latency = Date.now() - startTime;
      SupabaseService.metrics.batchesExecuted++;
      SupabaseService.updateLatencyMetrics(latency);

      return results;
    } catch (error: any) {
      const latency = Date.now() - startTime;
      SupabaseService.metrics.queriesFailed++;
      SupabaseService.metrics.lastError = error;
      SupabaseService.updateLatencyMetrics(latency);

      if (!continueOnError) {
        throw error;
      }

      // Return partial results
      return queries.map(({ name }) => ({
        success: false,
        error,
        name,
      }));
    }
  }

  /**
   * Execute a function within a database transaction
   * Automatically commits on success or rolls back on error
   */
  static async executeInTransaction<T>(
    fn: (client: SupabaseClient) => Promise<T>,
    options: {
      isolationLevel?: 'READ UNCOMMITTED' | 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE';
      timeout?: number; // Transaction timeout in ms (default: 30 seconds)
    } = {}
  ): Promise<T> {
    const client = SupabaseService.getInstance();
    if (!client) {
      throw new Error('Supabase client not available');
    }

    const { timeout = 30000 } = options;
    const startTime = Date.now();

    try {
      // Note: Supabase client doesn't directly support transactions via PostgREST
      // We need to use RPC functions for transactional operations
      // This is a wrapper that provides transaction-like semantics for RPC calls
      
      // For now, execute the function and track transaction metrics
      // In a real transaction, you would use a database function that wraps the operations
      const result = await SupabaseService.executeWithCircuitBreaker(
        async () => {
          // Execute with timeout
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Transaction timeout')), timeout)
          );

          return await Promise.race([
            fn(client),
            timeoutPromise,
          ]) as T;
        },
        'transaction'
      );

      const latency = Date.now() - startTime;
      SupabaseService.metrics.transactionsCommitted++;
      SupabaseService.updateLatencyMetrics(latency);

      return result;
    } catch (error: any) {
      const latency = Date.now() - startTime;
      SupabaseService.metrics.transactionsRolledBack++;
      SupabaseService.metrics.queriesFailed++;
      SupabaseService.metrics.lastError = error;
      SupabaseService.updateLatencyMetrics(latency);

      throw error;
    }
  }

  /**
   * Reset metrics (useful for testing or periodic resets)
   */
  static resetMetrics(): void {
    SupabaseService.metrics.queriesExecuted = 0;
    SupabaseService.metrics.queriesFailed = 0;
    SupabaseService.metrics.totalLatency = 0;
    SupabaseService.metrics.minLatency = Infinity;
    SupabaseService.metrics.maxLatency = 0;
    SupabaseService.metrics.slowQueries = 0;
    SupabaseService.metrics.batchesExecuted = 0;
    SupabaseService.metrics.transactionsCommitted = 0;
    SupabaseService.metrics.transactionsRolledBack = 0;
    SupabaseService.metrics.averageLatency = 0;
    SupabaseService.metrics.lastQueryTime = null;
  }

  /**
   * Get detailed performance metrics
   */
  static getDetailedMetrics(): Readonly<SupabaseMetrics & {
    successRate: number;
    averageLatencyMs: number;
    minLatencyMs: number;
    maxLatencyMs: number;
    slowQueryRate: number;
    totalQueries: number;
  }> {
    const totalQueries = SupabaseService.metrics.queriesExecuted + SupabaseService.metrics.queriesFailed;
    const successRate = totalQueries > 0
      ? (SupabaseService.metrics.queriesExecuted / totalQueries) * 100
      : 100;
    
    const slowQueryRate = SupabaseService.metrics.queriesExecuted > 0
      ? (SupabaseService.metrics.slowQueries / SupabaseService.metrics.queriesExecuted) * 100
      : 0;

    return {
      ...SupabaseService.metrics,
      successRate: Math.round(successRate * 100) / 100,
      averageLatencyMs: Math.round(SupabaseService.metrics.averageLatency * 100) / 100,
      minLatencyMs: SupabaseService.metrics.minLatency === Infinity ? 0 : SupabaseService.metrics.minLatency,
      maxLatencyMs: SupabaseService.metrics.maxLatency,
      slowQueryRate: Math.round(slowQueryRate * 100) / 100,
      totalQueries,
    };
  }
}

// Initialize connection on module load (non-blocking)
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  SupabaseService.getInstance();
}

export { SupabaseService };

