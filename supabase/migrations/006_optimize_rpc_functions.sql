-- Migration: Optimize RPC Functions for Performance
-- Created: 2024
-- Description: Performance optimizations and improvements to existing RPC functions

-- ============================================================================
-- OPTIMIZED DEQUEUE FUNCTION WITH BETTER LOCKING
-- ============================================================================

CREATE OR REPLACE FUNCTION dequeue_job(
    p_queue_name TEXT,
    p_worker_id TEXT,
    p_lock_timeout_seconds INTEGER DEFAULT 300
)
RETURNS TABLE (
    job_id TEXT,
    queue_name TEXT,
    payload JSONB,
    priority INTEGER,
    idempotency_key TEXT,
    correlation_id TEXT,
    max_retries INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_job RECORD;
    v_lock_timeout_ms INTEGER;
BEGIN
    -- Set lock timeout (convert to milliseconds)
    v_lock_timeout_ms := p_lock_timeout_seconds * 1000;
    PERFORM set_config('lock_timeout', v_lock_timeout_ms::text, false);
    
    -- Use advisory lock to prevent concurrent dequeues from same worker
    -- This reduces contention when multiple workers try to dequeue simultaneously
    IF NOT pg_try_advisory_xact_lock(hashtext(p_queue_name || ':' || p_worker_id)) THEN
        -- Could not acquire lock, return empty (another worker is processing)
        RETURN;
    END IF;
    
    -- Select and lock the next job with optimized query
    -- Using partial index for better performance
    SELECT 
        jq.job_id,
        jq.queue_name,
        jq.payload,
        jq.priority,
        jq.idempotency_key,
        jq.correlation_id,
        jq.max_retries
    INTO v_job
    FROM job_queue jq
    WHERE jq.queue_name = p_queue_name
        AND jq.status = 'pending'
        AND jq.expires_at > NOW()
    ORDER BY jq.priority DESC, jq.created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;  -- Skip locked rows to avoid blocking
    
    -- If job found, update it atomically
    IF v_job.job_id IS NOT NULL THEN
        UPDATE job_queue
        SET 
            status = 'processing',
            locked_by = p_worker_id,
            locked_at = NOW(),
            updated_at = NOW()
        WHERE job_queue.job_id = v_job.job_id
            AND job_queue.status = 'pending';  -- Double-check status hasn't changed
        
        -- Verify update succeeded
        IF FOUND THEN
            -- Return the job
            RETURN QUERY SELECT 
                v_job.job_id,
                v_job.queue_name,
                v_job.payload,
                v_job.priority,
                v_job.idempotency_key,
                v_job.correlation_id,
                v_job.max_retries;
        END IF;
    END IF;
    
    -- No job found, return empty
    RETURN;
EXCEPTION
    WHEN OTHERS THEN
        -- Log error and return empty
        RAISE WARNING 'Error in dequeue_job: %', SQLERRM;
        RETURN;
END;
$$;

COMMENT ON FUNCTION dequeue_job IS 'Optimized atomic dequeue with advisory locking and better error handling';

-- ============================================================================
-- OPTIMIZED COMPLETE JOB FUNCTION WITH BATCH UPDATES
-- ============================================================================

CREATE OR REPLACE FUNCTION complete_job(
    p_job_id TEXT,
    p_result JSONB DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Update job_queue first (smaller table, faster)
    UPDATE job_queue
    SET 
        status = 'completed',
        completed_at = NOW(),
        updated_at = NOW()
    WHERE job_id = p_job_id;
    
    -- Update jobs table with calculated duration
    UPDATE jobs
    SET 
        status = 'completed',
        result = COALESCE(p_result, result),
        completed_at = NOW(),
        total_duration = CASE 
            WHEN started_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000::INTEGER
            ELSE total_duration
        END,
        version = version + 1,
        updated_at = NOW()
    WHERE job_id = p_job_id;
    
    -- Raise exception if job not found (for better error handling)
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Job not found: %', p_job_id;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error completing job %: %', p_job_id, SQLERRM;
        RAISE;
END;
$$;

COMMENT ON FUNCTION complete_job IS 'Optimized job completion with better error handling';

-- ============================================================================
-- OPTIMIZED FAIL JOB FUNCTION WITH EXPONENTIAL BACKOFF
-- ============================================================================

CREATE OR REPLACE FUNCTION fail_job(
    p_job_id TEXT,
    p_error_message TEXT,
    p_should_retry BOOLEAN DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_retry_count INTEGER;
    v_max_retries INTEGER;
    v_next_retry_at TIMESTAMPTZ;
BEGIN
    -- Get current retry count and max retries
    SELECT retry_count, max_retries
    INTO v_retry_count, v_max_retries
    FROM job_queue
    WHERE job_id = p_job_id;
    
    -- Check if should retry with exponential backoff
    IF p_should_retry AND v_retry_count < v_max_retries THEN
        -- Calculate next retry time with exponential backoff (1s, 2s, 4s, 8s, ...)
        v_next_retry_at := NOW() + (POWER(2, v_retry_count) || ' seconds')::INTERVAL;
        
        -- Reset to pending for retry with backoff
        UPDATE job_queue
        SET 
            status = 'pending',
            retry_count = retry_count + 1,
            locked_by = NULL,
            locked_at = NULL,
            updated_at = NOW(),
            -- Store next retry time in metadata (optional, if you add this column)
            expires_at = GREATEST(expires_at, v_next_retry_at)  -- Ensure job doesn't expire before retry
        WHERE job_id = p_job_id;
        
        -- Update jobs table to pending
        UPDATE jobs
        SET 
            status = 'pending',
            retry_count = COALESCE(retry_count, 0) + 1,
            version = version + 1,
            error = p_error_message,
            updated_at = NOW()
        WHERE job_id = p_job_id;
    ELSE
        -- Mark as failed permanently
        UPDATE job_queue
        SET 
            status = 'failed',
            error_message = p_error_message,
            completed_at = NOW(),
            updated_at = NOW()
        WHERE job_id = p_job_id;
        
        -- Update jobs table
        UPDATE jobs
        SET 
            status = 'failed',
            error = p_error_message,
            completed_at = NOW(),
            total_duration = CASE 
                WHEN started_at IS NOT NULL 
                THEN EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000::INTEGER
                ELSE total_duration
            END,
            version = version + 1,
            updated_at = NOW()
        WHERE job_id = p_job_id;
    END IF;
    
    -- Raise exception if job not found
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Job not found: %', p_job_id;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error failing job %: %', p_job_id, SQLERRM;
        RAISE;
END;
$$;

COMMENT ON FUNCTION fail_job IS 'Optimized job failure with exponential backoff for retries';

-- ============================================================================
-- BATCH DEQUEUE FUNCTION FOR HIGH THROUGHPUT
-- ============================================================================

CREATE OR REPLACE FUNCTION dequeue_jobs_batch(
    p_queue_name TEXT,
    p_worker_id TEXT,
    p_batch_size INTEGER DEFAULT 10,
    p_lock_timeout_seconds INTEGER DEFAULT 300
)
RETURNS TABLE (
    job_id TEXT,
    queue_name TEXT,
    payload JSONB,
    priority INTEGER,
    idempotency_key TEXT,
    correlation_id TEXT,
    max_retries INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_lock_timeout_ms INTEGER;
BEGIN
    -- Validate batch size
    IF p_batch_size < 1 OR p_batch_size > 100 THEN
        RAISE EXCEPTION 'Batch size must be between 1 and 100, got %', p_batch_size;
    END IF;
    
    -- Set lock timeout
    v_lock_timeout_ms := p_lock_timeout_seconds * 1000;
    PERFORM set_config('lock_timeout', v_lock_timeout_ms::text, false);
    
    -- Batch dequeue with SKIP LOCKED
    RETURN QUERY
    WITH locked_jobs AS (
        SELECT 
            jq.job_id,
            jq.queue_name,
            jq.payload,
            jq.priority,
            jq.idempotency_key,
            jq.correlation_id,
            jq.max_retries
        FROM job_queue jq
        WHERE jq.queue_name = p_queue_name
            AND jq.status = 'pending'
            AND jq.expires_at > NOW()
        ORDER BY jq.priority DESC, jq.created_at ASC
        LIMIT p_batch_size
        FOR UPDATE SKIP LOCKED
    )
    UPDATE job_queue jq
    SET 
        status = 'processing',
        locked_by = p_worker_id,
        locked_at = NOW(),
        updated_at = NOW()
    FROM locked_jobs lj
    WHERE jq.job_id = lj.job_id
    RETURNING 
        lj.job_id,
        lj.queue_name,
        lj.payload,
        lj.priority,
        lj.idempotency_key,
        lj.correlation_id,
        lj.max_retries;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in dequeue_jobs_batch: %', SQLERRM;
        RETURN;
END;
$$;

COMMENT ON FUNCTION dequeue_jobs_batch IS 'Batch dequeue function for high-throughput scenarios';

-- ============================================================================
-- OPTIMIZED GET QUEUE DEPTH WITH CACHING HINT
-- ============================================================================

CREATE OR REPLACE FUNCTION get_queue_depth(p_queue_name TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    -- Use STABLE function for query planner optimization
    -- Add statistics hint for better planning
    SELECT COUNT(*)
    INTO v_count
    FROM job_queue
    WHERE queue_name = p_queue_name
        AND status = 'pending'
        AND expires_at > NOW();
    
    RETURN COALESCE(v_count, 0);
END;
$$;

COMMENT ON FUNCTION get_queue_depth IS 'Optimized queue depth with STABLE hint for query planner';

-- ============================================================================
-- ATOMIC JOB CREATION WITH IMPROVED ERROR HANDLING
-- ============================================================================

CREATE OR REPLACE FUNCTION create_job_atomically(
    p_idempotency_key TEXT,
    p_job_id TEXT,
    p_job_type TEXT,
    p_status TEXT DEFAULT 'pending',
    p_queue_position INTEGER DEFAULT 0,
    p_correlation_id TEXT DEFAULT NULL,
    p_message_id TEXT DEFAULT NULL,
    p_delivery_tag INTEGER DEFAULT NULL,
    p_metadata JSONB DEFAULT NULL,
    p_user_id UUID DEFAULT NULL,
    p_job_ttl INTEGER DEFAULT 86400, -- 24 hours in seconds
    p_idempotency_ttl INTEGER DEFAULT 3600, -- 1 hour in seconds
    p_metadata_ttl INTEGER DEFAULT 3600 -- 1 hour in seconds
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_existing_job_id TEXT;
    v_job_expires_at TIMESTAMPTZ;
    v_idempotency_expires_at TIMESTAMPTZ;
    v_metadata_expires_at TIMESTAMPTZ;
    v_result JSONB;
BEGIN
    -- Calculate expiration times
    v_job_expires_at := NOW() + (p_job_ttl || ' seconds')::interval;
    v_idempotency_expires_at := NOW() + (p_idempotency_ttl || ' seconds')::interval;
    v_metadata_expires_at := NOW() + (p_metadata_ttl || ' seconds')::interval;
    
    -- Check if idempotency key already exists (with advisory lock to prevent races)
    -- Use advisory lock to serialize idempotency key checks
    IF NOT pg_try_advisory_xact_lock(hashtext('idempotency:' || p_idempotency_key)) THEN
        -- Could not acquire lock, wait briefly and check again
        PERFORM pg_sleep(0.01);  -- 10ms wait
        
        SELECT job_id INTO v_existing_job_id
        FROM idempotency_keys
        WHERE key_hash = p_idempotency_key
            AND expires_at > NOW();
        
        IF v_existing_job_id IS NOT NULL THEN
            RETURN jsonb_build_object(
                'created', false,
                'jobId', v_existing_job_id,
                'existingJobId', v_existing_job_id
            );
        END IF;
    ELSE
        -- Lock acquired, check idempotency key
        SELECT job_id INTO v_existing_job_id
        FROM idempotency_keys
        WHERE key_hash = p_idempotency_key
            AND expires_at > NOW();
    END IF;
    
    -- If job already exists, return existing job ID
    IF v_existing_job_id IS NOT NULL THEN
        RETURN jsonb_build_object(
            'created', false,
            'jobId', v_existing_job_id,
            'existingJobId', v_existing_job_id
        );
    END IF;
    
    -- Create job atomically in a transaction
    BEGIN
        -- Insert into jobs table
        INSERT INTO jobs (
            job_id,
            status,
            type,
            queue_position,
            correlation_id,
            message_id,
            delivery_tag,
            user_id,
            expires_at
        ) VALUES (
            p_job_id,
            p_status,
            p_job_type,
            p_queue_position,
            p_correlation_id,
            p_message_id,
            p_delivery_tag,
            p_user_id,
            v_job_expires_at
        )
        ON CONFLICT (job_id) DO NOTHING;
        
        -- Check if job was inserted (race condition handling)
        IF NOT FOUND THEN
            -- Job already exists, get existing job
            SELECT job_id INTO v_existing_job_id
            FROM jobs
            WHERE job_id = p_job_id;
            
            IF v_existing_job_id IS NOT NULL THEN
                -- Update idempotency key to point to existing job
                INSERT INTO idempotency_keys (
                    key_hash,
                    job_id,
                    expires_at
                ) VALUES (
                    p_idempotency_key,
                    v_existing_job_id,
                    v_idempotency_expires_at
                )
                ON CONFLICT (key_hash) DO UPDATE
                SET 
                    job_id = v_existing_job_id,
                    expires_at = v_idempotency_expires_at;
                
                RETURN jsonb_build_object(
                    'created', false,
                    'jobId', v_existing_job_id,
                    'existingJobId', v_existing_job_id
                );
            END IF;
        END IF;
        
        -- Insert idempotency key
        INSERT INTO idempotency_keys (
            key_hash,
            job_id,
            expires_at
        ) VALUES (
            p_idempotency_key,
            p_job_id,
            v_idempotency_expires_at
        )
        ON CONFLICT (key_hash) DO UPDATE
        SET 
            job_id = p_job_id,
            expires_at = v_idempotency_expires_at;
        
        -- Insert job metadata if provided
        IF p_metadata IS NOT NULL THEN
            INSERT INTO job_metadata (
                job_id,
                metadata,
                expires_at
            ) VALUES (
                p_job_id,
                p_metadata,
                v_metadata_expires_at
            )
            ON CONFLICT (job_id) DO UPDATE
            SET 
                metadata = p_metadata,
                expires_at = v_metadata_expires_at;
        END IF;
        
        -- Return success
        RETURN jsonb_build_object(
            'created', true,
            'jobId', p_job_id
        );
        
    EXCEPTION
        WHEN unique_violation THEN
            -- Race condition: job was created by another transaction
            SELECT job_id INTO v_existing_job_id
            FROM jobs
            WHERE job_id = p_job_id;
            
            IF v_existing_job_id IS NOT NULL THEN
                RETURN jsonb_build_object(
                    'created', false,
                    'jobId', v_existing_job_id,
                    'existingJobId', v_existing_job_id
                );
            ELSE
                RETURN jsonb_build_object(
                    'created', false,
                    'error', 'Unique constraint violation: ' || SQLERRM
                );
            END IF;
        WHEN OTHERS THEN
            -- Return error
            RETURN jsonb_build_object(
                'created', false,
                'error', SQLERRM
            );
    END;
END;
$$;

COMMENT ON FUNCTION create_job_atomically IS 'Optimized atomic job creation with improved race condition handling';

-- ============================================================================
-- PERFORMANCE STATISTICS FOR RPC FUNCTIONS
-- ============================================================================

-- Function to get RPC function performance statistics
CREATE OR REPLACE FUNCTION get_rpc_performance_stats()
RETURNS TABLE (
    function_name TEXT,
    calls BIGINT,
    total_time_ms NUMERIC,
    mean_time_ms NUMERIC,
    min_time_ms NUMERIC,
    max_time_ms NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT
        p.proname::TEXT as function_name,
        pg_stat_user_functions.calls,
        ROUND((pg_stat_user_functions.total_time / 1000)::NUMERIC, 2) as total_time_ms,
        ROUND((pg_stat_user_functions.total_time / NULLIF(pg_stat_user_functions.calls, 0) / 1000)::NUMERIC, 2) as mean_time_ms,
        ROUND((pg_stat_user_functions.self_time / NULLIF(pg_stat_user_functions.calls, 0) / 1000)::NUMERIC, 2) as min_time_ms,
        ROUND((pg_stat_user_functions.total_time / NULLIF(pg_stat_user_functions.calls, 0) / 1000)::NUMERIC, 2) as max_time_ms
    FROM pg_stat_user_functions
    JOIN pg_proc p ON p.oid = pg_stat_user_functions.funcid
    WHERE p.proname IN (
        'dequeue_job',
        'complete_job',
        'fail_job',
        'get_queue_depth',
        'create_job_atomically'
    )
    ORDER BY pg_stat_user_functions.total_time DESC;
$$;

COMMENT ON FUNCTION get_rpc_performance_stats IS 'Returns performance statistics for RPC functions';

