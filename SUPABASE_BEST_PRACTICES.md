# Supabase Best Practices Implementation

This document outlines the world-class Supabase setup and performance optimizations implemented in the meowacc backend.

## Table of Contents

1. [Overview](#overview)
2. [Connection Management](#connection-management)
3. [Database Performance](#database-performance)
4. [Security (RLS Policies)](#security-rls-policies)
5. [Query Optimization](#query-optimization)
6. [Monitoring & Observability](#monitoring--observability)
7. [Error Handling & Resilience](#error-handling--resilience)
8. [Storage Optimizations](#storage-optimizations)
9. [Production Checklist](#production-checklist)

---

## Overview

The Supabase implementation has been enhanced with industry best practices including:

- ✅ **Optimized connection pooling** with keep-alive connections
- ✅ **Advanced indexing strategies** (partial, covering, BRIN indexes)
- ✅ **Comprehensive RLS policies** for production security
- ✅ **Query performance monitoring** and statistics
- ✅ **Enhanced error handling** with retry logic and circuit breakers
- ✅ **Database maintenance functions** for optimal performance
- ✅ **Audit logging** for security and compliance

---

## Connection Management

### Enhanced Supabase Client Configuration

The Supabase client is configured with best practices for production:

```typescript
// Key features:
- Connection keep-alive for pooling efficiency
- Timeout handling (10 second connection timeout)
- Circuit breaker pattern for resilience
- Metrics tracking for observability
- Graceful degradation on failures
```

### Connection Pooling

**Best Practices Implemented:**

1. **Keep-Alive Connections**: Configured with `Connection: keep-alive` header for efficient connection reuse
2. **Singleton Pattern**: Single client instance shared across the application
3. **Lazy Initialization**: Connections created on-demand
4. **Circuit Breaker**: Automatic failure detection and recovery

**Configuration:**
- Circuit breaker threshold: 5 failures
- Circuit breaker timeout: 60 seconds
- Connection timeout: 10 seconds

### Monitoring Connections

Use the monitoring function to track connection pool usage:

```sql
SELECT * FROM get_connection_stats();
```

This returns:
- Active connections by state
- Maximum connections allowed
- Connection usage percentage

---

## Database Performance

### Indexing Strategy

#### 1. Partial Indexes

Optimized indexes for common query patterns:

```sql
-- Pending jobs query (most common)
CREATE INDEX idx_job_queue_pending_optimized 
ON job_queue(queue_name, priority DESC, created_at ASC) 
WHERE status = 'pending' AND expires_at > NOW();
```

**Benefits:**
- Smaller index size (only includes relevant rows)
- Faster index scans
- Better cache utilization

#### 2. Covering Indexes

Indexes that include frequently accessed columns to avoid table lookups:

```sql
-- Covering index for dequeue operations
CREATE INDEX idx_job_queue_dequeue_covering 
ON job_queue(queue_name, status, priority DESC, created_at ASC) 
INCLUDE (job_id, payload, idempotency_key, max_retries, expires_at)
WHERE status = 'pending';
```

**Benefits:**
- Avoids additional table lookups
- Faster query execution
- Reduced I/O operations

#### 3. BRIN Indexes

For large, sequential data (time-series):

```sql
-- BRIN index for time-based queries (10x smaller than B-tree)
CREATE INDEX idx_jobs_created_at_brin 
ON jobs USING BRIN(created_at);
```

**Benefits:**
- 10x smaller than equivalent B-tree index
- Excellent for time-range queries
- Ideal for append-heavy workloads

#### 4. Composite Indexes

Multi-column indexes for common join patterns:

```sql
-- Optimize user-related queries
CREATE INDEX idx_jobs_user_type_status 
ON jobs(user_id, type, status) 
WHERE user_id IS NOT NULL;
```

### Query Performance Monitoring

#### Get Slow Queries

```sql
-- Find queries running longer than 1 second
SELECT * FROM get_slow_queries(1000);
```

#### Table Statistics

```sql
-- Get table sizes and maintenance info
SELECT * FROM get_table_stats();
```

#### Index Usage Statistics

```sql
-- Identify unused or inefficient indexes
SELECT * FROM get_index_stats();
```

### Statistics Configuration

Increased statistics targets for better query planning:

```sql
-- Higher statistics = better query plans (at cost of more storage)
ALTER TABLE job_queue ALTER COLUMN queue_name SET STATISTICS 1000;
ALTER TABLE job_queue ALTER COLUMN status SET STATISTICS 1000;
```

---

## Security (RLS Policies)

### Comprehensive RLS Implementation

All tables have Row Level Security (RLS) enabled with production-ready policies:

#### Job Queue Policies

- ✅ Users can view their own jobs
- ✅ Users can insert their own jobs
- ✅ Service role has full access (bypasses RLS)
- ✅ Unauthenticated access support for backward compatibility

#### Jobs Table Policies

- ✅ Users can view their own job status
- ✅ Users can update their own jobs (limited fields)
- ✅ Users can cancel their own pending jobs
- ✅ Job creation restricted to backend service

#### User Files Policies

- ✅ Users can manage only their own files
- ✅ Storage stats protected from user modification
- ✅ File metadata updates restricted

### Audit Logging

Comprehensive audit trail for security monitoring:

```sql
-- Log audit events
SELECT log_audit_event(
    'file_upload',
    'user_files',
    'file-id-123',
    '{"file_size": 1024}'::jsonb
);
```

**Audit Log Features:**
- User action tracking
- Resource-level logging
- IP address and user agent capture
- JSONB details field for flexible metadata

### Rate Limiting

Database-level rate limiting helpers:

```sql
-- Check rate limit for user action
SELECT * FROM check_rate_limit(
    'user-uuid',
    'file_upload',
    100,  -- limit
    3600  -- window (seconds)
);
```

---

## Query Optimization

### Optimized RPC Functions

All RPC functions have been optimized with:

1. **Advisory Locks**: Prevent race conditions
2. **Error Handling**: Comprehensive exception handling
3. **Performance Hints**: STABLE markers for query planner
4. **Batch Operations**: Batch dequeue for high throughput

#### Enhanced Dequeue Function

```sql
-- Optimized with advisory locks and better error handling
SELECT * FROM dequeue_job('ai.analyze', 'worker-123', 300);
```

**Improvements:**
- Advisory lock to prevent concurrent dequeues
- Double-check status before update
- Better error messages
- SKIP LOCKED for non-blocking operations

#### Batch Dequeue

For high-throughput scenarios:

```sql
-- Dequeue up to 10 jobs at once
SELECT * FROM dequeue_jobs_batch('ai.analyze', 'worker-123', 10);
```

### Query Plan Analysis

```sql
-- Analyze query performance
SELECT * FROM analyze_query_plan('SELECT * FROM jobs WHERE status = ''pending''');
```

---

## Monitoring & Observability

### Performance Metrics

#### RPC Function Statistics

```sql
-- Get performance stats for all RPC functions
SELECT * FROM get_rpc_performance_stats();
```

Returns:
- Function call counts
- Total execution time
- Mean, min, max execution times

#### Connection Monitoring

```sql
-- Monitor connection pool usage
SELECT * FROM get_connection_stats();
```

#### Slow Query Detection

```sql
-- Find currently running slow queries
SELECT * FROM get_slow_queries(1000);  -- Queries > 1 second
```

### Health Checks

The Supabase service provides built-in health checks:

```typescript
// Check if Supabase is healthy
const isHealthy = await SupabaseService.isHealthy();

// Wait for Supabase to be healthy (startup)
const ready = await SupabaseService.waitForHealthy(30000);
```

### Circuit Breaker Status

```typescript
// Get circuit breaker status
const status = SupabaseService.getCircuitBreakerStatus();
// Returns: state, failures, lastFailureTime, timeUntilRetry
```

---

## Error Handling & Resilience

### Circuit Breaker Pattern

Automatic failure detection and recovery:

- **State**: Closed (normal) → Open (failing) → Half-Open (testing)
- **Threshold**: 5 consecutive failures
- **Timeout**: 60 seconds before retry

### Retry Logic

All operations include intelligent retry logic:

1. **Exponential Backoff**: Retry delays increase exponentially
2. **Retryable Error Detection**: Only retries on transient errors
3. **Max Retries**: Configurable per operation (default: 3)

### Storage Upload Retries

File uploads include:
- Quota checking before upload
- Retry on network errors (429, 503, 502)
- Exponential backoff between retries
- Automatic cleanup on failure

---

## Storage Optimizations

### File Upload Enhancements

1. **Pre-upload Quota Check**: Validates storage quota before upload
2. **Retry Logic**: Automatic retries on transient errors
3. **Cache Control**: 1-hour cache for uploaded files
4. **Error Recovery**: Automatic cleanup on database insert failure

### Storage Service Features

- ✅ Circuit breaker protection
- ✅ Retryable error detection
- ✅ Automatic quota validation
- ✅ Signed URL generation with expiration

---

## Production Checklist

### Pre-Deployment

- [ ] Run all migrations in order:
  - [ ] `001_create_tables.sql`
  - [ ] `002_create_rpc_functions.sql`
  - [ ] `003_add_user_accounts.sql`
  - [ ] `003_create_cleanup_schedule.sql`
  - [ ] `004_performance_optimizations.sql`
  - [ ] `005_production_rls_policies.sql`
  - [ ] `006_optimize_rpc_functions.sql`

- [ ] Configure environment variables:
  ```bash
  SUPABASE_URL=https://your-project.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
  ```

- [ ] Verify connection pooling configuration in Supabase Dashboard

### Post-Deployment

- [ ] Run table statistics update:
  ```sql
  SELECT vacuum_analyze_job_tables();
  ```

- [ ] Monitor connection pool usage:
  ```sql
  SELECT * FROM get_connection_stats();
  ```

- [ ] Check index usage:
  ```sql
  SELECT * FROM get_index_stats() WHERE unused = true;
  ```

- [ ] Verify RLS policies:
  ```sql
  -- Test user access
  SELECT * FROM jobs WHERE user_id = auth.uid();
  ```

### Ongoing Maintenance

#### Weekly Tasks

1. **Monitor Slow Queries**:
   ```sql
   SELECT * FROM get_slow_queries(1000);
   ```

2. **Check Index Usage**:
   ```sql
   SELECT * FROM get_index_stats();
   -- Remove unused indexes if found
   ```

3. **Review Connection Pool Usage**:
   ```sql
   SELECT * FROM get_connection_stats();
   ```

#### Monthly Tasks

1. **VACUUM and ANALYZE**:
   ```sql
   SELECT vacuum_analyze_job_tables();
   ```

2. **Update Statistics**:
   ```sql
   ANALYZE job_queue;
   ANALYZE jobs;
   ANALYZE user_files;
   ```

3. **Review Audit Logs**:
   ```sql
   SELECT * FROM audit_log 
   WHERE created_at > NOW() - INTERVAL '30 days'
   ORDER BY created_at DESC;
   ```

### Performance Tuning

#### If experiencing slow queries:

1. Check for missing indexes:
   ```sql
   SELECT * FROM get_slow_queries(1000);
   -- Analyze query plans and add indexes as needed
   ```

2. Review table statistics:
   ```sql
   SELECT * FROM get_table_stats();
   -- Ensure statistics are up-to-date
   ```

3. Monitor connection pool:
   ```sql
   SELECT * FROM get_connection_stats();
   -- Adjust pool size if needed
   ```

#### If experiencing connection issues:

1. Check circuit breaker status:
   ```typescript
   SupabaseService.getCircuitBreakerStatus();
   ```

2. Review connection metrics:
   ```sql
   SELECT * FROM get_connection_stats();
   ```

3. Check for connection leaks:
   ```sql
   SELECT * FROM pg_stat_activity 
   WHERE state = 'idle' 
   AND query_start < NOW() - INTERVAL '5 minutes';
   ```

---

## Best Practices Summary

### Do's ✅

1. **Use connection pooling** - Always use Supabase client singleton
2. **Monitor performance** - Regularly check slow queries and index usage
3. **Use RLS policies** - Never disable RLS in production
4. **Implement retries** - All external operations should have retry logic
5. **Use indexes wisely** - Partial and covering indexes for common queries
6. **Monitor connections** - Track connection pool usage
7. **Regular maintenance** - VACUUM and ANALYZE weekly

### Don'ts ❌

1. **Don't disable RLS** - Security risk
2. **Don't over-index** - Indexes slow down writes
3. **Don't ignore slow queries** - Monitor and optimize
4. **Don't skip error handling** - Always handle failures gracefully
5. **Don't hardcode credentials** - Use environment variables
6. **Don't skip monitoring** - Set up alerts for critical metrics

---

## Additional Resources

- [Supabase Documentation](https://supabase.com/docs)
- [PostgreSQL Performance Tuning](https://www.postgresql.org/docs/current/performance-tips.html)
- [Connection Pooling Guide](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Query Optimization Guide](https://supabase.com/docs/guides/database/query-optimization)

---

## Support

For issues or questions:
1. Check Supabase Dashboard logs
2. Review query performance stats
3. Check circuit breaker status
4. Review connection pool metrics

