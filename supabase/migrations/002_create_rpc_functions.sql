-- Migration: Create RPC functions for queue operations
-- Created: 2024
-- Description: Creates all stored procedures (RPC functions) used by the queue service

-- ============================================================================
-- Function: dequeue_job
-- Purpose: Atomically dequeue next job from queue using SELECT FOR UPDATE SKIP LOCKED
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
BEGIN
    -- Set lock timeout (in milliseconds)
    PERFORM set_config('lock_timeout', (p_lock_timeout_seconds || '000')::text, false);
    
    -- Select and lock the next job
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
    FOR UPDATE SKIP LOCKED
    LIMIT 1;
    
    -- If job found, update it
    IF v_job.job_id IS NOT NULL THEN
        UPDATE job_queue
        SET 
            status = 'processing',
            locked_by = p_worker_id,
            locked_at = NOW()
        WHERE job_id = v_job.job_id;
        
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
    
    -- No job found, return empty
    RETURN;
END;
$$;

COMMENT ON FUNCTION dequeue_job IS 'Atomically dequeues next job from queue using SELECT FOR UPDATE SKIP LOCKED';

-- ============================================================================
-- Function: complete_job
-- Purpose: Mark job as completed in both job_queue and jobs tables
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
    -- Update job_queue
    UPDATE job_queue
    SET 
        status = 'completed',
        completed_at = NOW()
    WHERE job_id = p_job_id;
    
    -- Update jobs table
    UPDATE jobs
    SET 
        status = 'completed',
        result = COALESCE(p_result, result),
        completed_at = NOW(),
        total_duration = CASE 
            WHEN started_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (NOW() - started_at)) * 1000::INTEGER
            ELSE NULL
        END,
        version = version + 1
    WHERE job_id = p_job_id;
END;
$$;

COMMENT ON FUNCTION complete_job IS 'Marks job as completed in both job_queue and jobs tables';

-- ============================================================================
-- Function: fail_job
-- Purpose: Mark job as failed with retry logic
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
BEGIN
    -- Get current retry count and max retries
    SELECT retry_count, max_retries
    INTO v_retry_count, v_max_retries
    FROM job_queue
    WHERE job_id = p_job_id;
    
    -- Check if should retry
    IF p_should_retry AND v_retry_count < v_max_retries THEN
        -- Reset to pending for retry
        UPDATE job_queue
        SET 
            status = 'pending',
            retry_count = retry_count + 1,
            locked_by = NULL,
            locked_at = NULL
        WHERE job_id = p_job_id;
        
        -- Update jobs table to pending
        UPDATE jobs
        SET 
            status = 'pending',
            retry_count = COALESCE(retry_count, 0) + 1,
            version = version + 1
        WHERE job_id = p_job_id;
    ELSE
        -- Mark as failed
        UPDATE job_queue
        SET 
            status = 'failed',
            error_message = p_error_message,
            completed_at = NOW()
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
                ELSE NULL
            END,
            version = version + 1
        WHERE job_id = p_job_id;
    END IF;
END;
$$;

COMMENT ON FUNCTION fail_job IS 'Marks job as failed with automatic retry logic';

-- ============================================================================
-- Function: get_queue_depth
-- Purpose: Get count of pending jobs in queue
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
    SELECT COUNT(*)
    INTO v_count
    FROM job_queue
    WHERE queue_name = p_queue_name
        AND status = 'pending'
        AND expires_at > NOW();
    
    RETURN COALESCE(v_count, 0);
END;
$$;

COMMENT ON FUNCTION get_queue_depth IS 'Returns count of pending jobs in queue';

-- ============================================================================
-- Function: create_job_atomically
-- Purpose: Atomically create job with idempotency check, job status, and metadata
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
    
    -- Check if idempotency key already exists
    SELECT job_id INTO v_existing_job_id
    FROM idempotency_keys
    WHERE key_hash = p_idempotency_key
        AND expires_at > NOW();
    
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
        
        -- If job already exists (race condition), get existing job
        IF NOT FOUND THEN
            SELECT job_id INTO v_existing_job_id
            FROM jobs
            WHERE job_id = p_job_id;
            
            IF v_existing_job_id IS NOT NULL THEN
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
        WHEN OTHERS THEN
            -- Return error
            RETURN jsonb_build_object(
                'created', false,
                'error', SQLERRM
            );
    END;
END;
$$;

COMMENT ON FUNCTION create_job_atomically IS 'Atomically creates job with idempotency check, job status, and metadata';

-- ============================================================================
-- Function: pg_try_advisory_xact_lock_int (helper for distributed locking)
-- Purpose: Try to acquire a PostgreSQL advisory lock (transaction-level)
-- Note: Wrapper for integer lock IDs (Postgres built-in uses BIGINT)
-- ============================================================================
-- Note: pg_try_advisory_xact_lock is a built-in Postgres function
-- This wrapper allows using integer lock IDs more easily
CREATE OR REPLACE FUNCTION pg_try_advisory_xact_lock_int(lock_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT pg_try_advisory_xact_lock(lock_id::BIGINT);
$$;

COMMENT ON FUNCTION pg_try_advisory_xact_lock IS 'Helper function for distributed locking using PostgreSQL advisory locks';

