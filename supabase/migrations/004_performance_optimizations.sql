-- Migration: Performance Optimizations and Best Practices
-- Created: 2024
-- Description: Adds performance optimizations, additional indexes, query tuning, and monitoring functions

-- ============================================================================
-- PARTIAL INDEXES FOR COMMON QUERY PATTERNS
-- ============================================================================

-- Optimize for pending jobs query (most common)
-- Note: Cannot use NOW() in index predicate, so we filter on status only
-- The expires_at check will be done in the query
CREATE INDEX IF NOT EXISTS idx_job_queue_pending_optimized 
ON job_queue(queue_name, priority DESC, created_at ASC) 
WHERE status = 'pending';

-- Optimize for processing jobs query (monitoring)
CREATE INDEX IF NOT EXISTS idx_job_queue_processing 
ON job_queue(queue_name, locked_at ASC) 
WHERE status = 'processing';

-- Optimize for expired cleanup
-- Note: Cannot use NOW() in index predicate, so we index on expires_at
-- The expiration check will be done in the query
CREATE INDEX IF NOT EXISTS idx_job_queue_expired_cleanup 
ON job_queue(expires_at);

-- Optimize jobs table for status queries
CREATE INDEX IF NOT EXISTS idx_jobs_user_status 
ON jobs(user_id, status, created_at DESC) 
WHERE user_id IS NOT NULL;

-- Optimize for completed jobs (reporting)
-- Note: Cannot use NOW() in index predicate, so we index on status and completed_at
-- The time filter will be done in the query
CREATE INDEX IF NOT EXISTS idx_jobs_completed_recent 
ON jobs(completed_at DESC) 
WHERE status = 'completed';

-- ============================================================================
-- COMPOSITE INDEXES FOR COMMON JOIN PATTERNS
-- ============================================================================

-- Optimize job_queue joins with jobs table
CREATE INDEX IF NOT EXISTS idx_job_queue_job_id_status 
ON job_queue(job_id, status);

-- Optimize user-related queries
CREATE INDEX IF NOT EXISTS idx_jobs_user_type_status 
ON jobs(user_id, type, status) 
WHERE user_id IS NOT NULL;

-- ============================================================================
-- COVERING INDEXES (Include frequently accessed columns)
-- ============================================================================

-- Covering index for dequeue operations (avoids table lookups)
CREATE INDEX IF NOT EXISTS idx_job_queue_dequeue_covering 
ON job_queue(queue_name, status, priority DESC, created_at ASC) 
INCLUDE (job_id, payload, idempotency_key, max_retries, expires_at)
WHERE status = 'pending';

-- Covering index for job status queries
CREATE INDEX IF NOT EXISTS idx_jobs_status_covering 
ON jobs(status, created_at DESC) 
INCLUDE (job_id, type, user_id, version, expires_at)
WHERE status IN ('pending', 'processing');

-- ============================================================================
-- BRIN INDEXES FOR LARGE, SEQUENTIAL DATA
-- ============================================================================

-- BRIN index for time-based queries on large tables (much smaller than B-tree)
CREATE INDEX IF NOT EXISTS idx_jobs_created_at_brin 
ON jobs USING BRIN(created_at);

CREATE INDEX IF NOT EXISTS idx_job_queue_created_at_brin 
ON job_queue USING BRIN(created_at);

-- ============================================================================
-- FUNCTIONAL INDEXES FOR COMMON EXPRESSIONS
-- ============================================================================

-- Index for JSONB queries on metadata
-- Note: GIN index on text expressions requires operator class, so we index the full JSONB
-- Queries using metadata->>'messageId' will still benefit from the GIN index on metadata

-- Index for JSONB queries on payload patterns
CREATE INDEX IF NOT EXISTS idx_job_queue_payload_gin 
ON job_queue USING GIN (payload);

-- ============================================================================
-- QUERY PERFORMANCE MONITORING FUNCTIONS
-- ============================================================================

-- Function to get slow queries
CREATE OR REPLACE FUNCTION get_slow_queries(min_duration_ms INTEGER DEFAULT 1000)
RETURNS TABLE (
    pid INTEGER,
    usename TEXT,
    application_name TEXT,
    query_start TIMESTAMPTZ,
    state TEXT,
    wait_event_type TEXT,
    wait_event TEXT,
    query TEXT,
    duration_ms NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT
        pid,
        usename::TEXT,
        application_name,
        query_start,
        state,
        wait_event_type,
        wait_event,
        LEFT(query, 200) as query,
        EXTRACT(EPOCH FROM (NOW() - query_start)) * 1000 as duration_ms
    FROM pg_stat_activity
    WHERE state = 'active'
        AND query_start < NOW() - (min_duration_ms || ' milliseconds')::interval
        AND pid != pg_backend_pid()
    ORDER BY query_start;
$$;

COMMENT ON FUNCTION get_slow_queries IS 'Returns currently running queries that exceed the specified duration threshold';

-- Function to get table statistics and bloat
CREATE OR REPLACE FUNCTION get_table_stats()
RETURNS TABLE (
    schemaname TEXT,
    tablename TEXT,
    table_size TEXT,
    index_size TEXT,
    total_size TEXT,
    row_count BIGINT,
    last_vacuum TIMESTAMPTZ,
    last_autovacuum TIMESTAMPTZ,
    last_analyze TIMESTAMPTZ,
    last_autoanalyze TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT
        schemaname::TEXT,
        tablename::TEXT,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_indexes_size(schemaname||'.'||tablename)) as table_size,
        pg_size_pretty(pg_indexes_size(schemaname||'.'||tablename)) as index_size,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as total_size,
        n_live_tup as row_count,
        last_vacuum,
        last_autovacuum,
        last_analyze,
        last_autoanalyze
    FROM pg_stat_user_tables
    WHERE schemaname = 'public'
        AND tablename IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata', 'user_profiles', 'user_files')
    ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
$$;

COMMENT ON FUNCTION get_table_stats IS 'Returns statistics and maintenance information for job-related tables';

-- Function to get index usage statistics
CREATE OR REPLACE FUNCTION get_index_stats()
RETURNS TABLE (
    schemaname TEXT,
    tablename TEXT,
    indexname TEXT,
    index_size TEXT,
    idx_scan BIGINT,
    idx_tup_read BIGINT,
    idx_tup_fetch BIGINT,
    unused BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT
        schemaname::TEXT,
        tablename::TEXT,
        indexname::TEXT,
        pg_size_pretty(pg_relation_size(indexrelid)) as index_size,
        idx_scan,
        idx_tup_read,
        idx_tup_fetch,
        (idx_scan = 0) as unused
    FROM pg_stat_user_indexes
    WHERE schemaname = 'public'
        AND tablename IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata', 'user_profiles', 'user_files')
    ORDER BY pg_relation_size(indexrelid) DESC;
$$;

COMMENT ON FUNCTION get_index_stats IS 'Returns index usage statistics to identify unused or inefficient indexes';

-- ============================================================================
-- CONNECTION POOL MONITORING
-- ============================================================================

-- Function to monitor connection pool usage
CREATE OR REPLACE FUNCTION get_connection_stats()
RETURNS TABLE (
    state TEXT,
    count BIGINT,
    max_connections INTEGER,
    connection_usage_percent NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    WITH connection_counts AS (
        SELECT 
            state,
            COUNT(*) as count
        FROM pg_stat_activity
        WHERE datname = current_database()
        GROUP BY state
    ),
    max_conn AS (
        SELECT setting::INTEGER as max_connections
        FROM pg_settings
        WHERE name = 'max_connections'
    )
    SELECT
        COALESCE(cc.state, 'total')::TEXT as state,
        COALESCE(cc.count, (SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database()))::BIGINT as count,
        mc.max_connections,
        ROUND((COALESCE(cc.count, 0)::NUMERIC / mc.max_connections * 100), 2) as connection_usage_percent
    FROM max_conn mc
    CROSS JOIN connection_counts cc
    UNION ALL
    SELECT
        'total'::TEXT,
        (SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database())::BIGINT,
        (SELECT setting::INTEGER FROM pg_settings WHERE name = 'max_connections'),
        ROUND((SELECT COUNT(*)::NUMERIC FROM pg_stat_activity WHERE datname = current_database()) / 
              (SELECT setting::NUMERIC FROM pg_settings WHERE name = 'max_connections') * 100, 2);
$$;

COMMENT ON FUNCTION get_connection_stats IS 'Returns connection pool usage statistics';

-- ============================================================================
-- QUERY PLAN ANALYSIS HELPERS
-- ============================================================================

-- Function to analyze query plan cost
CREATE OR REPLACE FUNCTION analyze_query_plan(query_text TEXT)
RETURNS TABLE (
    node_type TEXT,
    relation_name TEXT,
    cost_start NUMERIC,
    cost_end NUMERIC,
    actual_time_start NUMERIC,
    actual_time_end NUMERIC,
    rows BIGINT,
    filter TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    EXECUTE format('EXPLAIN (FORMAT JSON) %s', query_text);
END;
$$;

-- ============================================================================
-- AUTO-ANALYZE CONFIGURATION
-- ============================================================================

-- Enable auto-analyze with more aggressive settings for frequently updated tables
-- This ensures query planner has up-to-date statistics

-- Note: These settings are typically configured at the database level
-- but we can set them per-table for critical tables

-- Set statistics target for job_queue (default is 100, increase for better planning)
ALTER TABLE job_queue ALTER COLUMN queue_name SET STATISTICS 1000;
ALTER TABLE job_queue ALTER COLUMN status SET STATISTICS 1000;
ALTER TABLE job_queue ALTER COLUMN priority SET STATISTICS 500;

-- Set statistics target for jobs table
ALTER TABLE jobs ALTER COLUMN status SET STATISTICS 1000;
ALTER TABLE jobs ALTER COLUMN type SET STATISTICS 500;

-- ============================================================================
-- VACUUM AND MAINTENANCE OPTIMIZATION
-- ============================================================================

-- Function to vacuum and analyze specific tables
CREATE OR REPLACE FUNCTION vacuum_analyze_job_tables()
RETURNS TABLE (
    table_name TEXT,
    vacuumed BOOLEAN,
    analyzed BOOLEAN,
    duration_ms NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    start_time TIMESTAMPTZ;
    end_time TIMESTAMPTZ;
    tbl TEXT;
BEGIN
    FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' 
               AND tablename IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata')
    LOOP
        start_time := NOW();
        
        -- VACUUM ANALYZE
        EXECUTE format('VACUUM ANALYZE %I', tbl);
        
        end_time := NOW();
        
        RETURN QUERY SELECT
            tbl::TEXT as table_name,
            TRUE as vacuumed,
            TRUE as analyzed,
            EXTRACT(EPOCH FROM (end_time - start_time)) * 1000 as duration_ms;
    END LOOP;
END;
$$;

COMMENT ON FUNCTION vacuum_analyze_job_tables IS 'Vacuums and analyzes all job-related tables for optimal performance';

-- ============================================================================
-- UPDATE STATISTICS FOR QUERY PLANNER
-- ============================================================================

-- Run analyze on critical tables to update statistics immediately
ANALYZE job_queue;
ANALYZE jobs;
ANALYZE idempotency_keys;
ANALYZE job_metadata;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON INDEX idx_job_queue_pending_optimized IS 'Optimized partial index for dequeue operations on pending jobs';
COMMENT ON INDEX idx_job_queue_dequeue_covering IS 'Covering index to avoid table lookups during dequeue';
COMMENT ON INDEX idx_jobs_created_at_brin IS 'BRIN index for efficient time-range queries on large tables';

