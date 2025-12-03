-- Migration: Advanced Features and Improvements
-- Created: 2024
-- Description: Dead letter queue, enhanced metrics, and advanced error handling

-- ============================================================================
-- DEAD LETTER QUEUE TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS dead_letter_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id TEXT NOT NULL,
    queue_name TEXT NOT NULL,
    payload JSONB NOT NULL,
    error_message TEXT NOT NULL,
    error_stack TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL,
    failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_retry_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'failed' CHECK (status IN ('failed', 'retrying', 'recovered')),
    metadata JSONB,
    user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for dead letter queue
CREATE INDEX IF NOT EXISTS idx_dlq_job_id ON dead_letter_queue(job_id);
CREATE INDEX IF NOT EXISTS idx_dlq_queue_name ON dead_letter_queue(queue_name);
CREATE INDEX IF NOT EXISTS idx_dlq_status ON dead_letter_queue(status) WHERE status = 'failed';
CREATE INDEX IF NOT EXISTS idx_dlq_failed_at ON dead_letter_queue(failed_at DESC);
CREATE INDEX IF NOT EXISTS idx_dlq_user_id ON dead_letter_queue(user_id) WHERE user_id IS NOT NULL;

COMMENT ON TABLE dead_letter_queue IS 'Stores jobs that have failed after all retries';
COMMENT ON COLUMN dead_letter_queue.status IS 'Status: failed (final failure), retrying (being retried), recovered (successfully reprocessed)';

-- ============================================================================
-- PERFORMANCE METRICS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS performance_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_type TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    value NUMERIC NOT NULL,
    tags JSONB,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance metrics
CREATE INDEX IF NOT EXISTS idx_metrics_type_name ON performance_metrics(metric_type, metric_name);
CREATE INDEX IF NOT EXISTS idx_metrics_timestamp ON performance_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_metrics_type_timestamp ON performance_metrics(metric_type, timestamp DESC);

COMMENT ON TABLE performance_metrics IS 'Stores performance metrics for monitoring and analysis';
COMMENT ON COLUMN performance_metrics.metric_type IS 'Type: query_latency, storage_operation, queue_depth, etc.';
COMMENT ON COLUMN performance_metrics.metric_name IS 'Specific metric name: get_job, upload_file, dequeue_job, etc.';
COMMENT ON COLUMN performance_metrics.value IS 'Metric value (latency in ms, count, etc.)';
COMMENT ON COLUMN performance_metrics.tags IS 'Additional metadata as JSON: queue_name, user_id, etc.';

-- ============================================================================
-- ENHANCED FAIL JOB FUNCTION WITH DEAD LETTER QUEUE
-- ============================================================================

CREATE OR REPLACE FUNCTION fail_job_with_dlq(
    p_job_id TEXT,
    p_error_message TEXT,
    p_error_stack TEXT DEFAULT NULL,
    p_should_retry BOOLEAN DEFAULT false,
    p_metadata JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_job RECORD;
    v_retry_count INTEGER;
    v_max_retries INTEGER;
    v_queue_name TEXT;
    v_payload JSONB;
    v_user_id UUID;
    v_final_status TEXT;
BEGIN
    -- Get job details
    SELECT 
        jq.job_id,
        jq.queue_name,
        jq.payload,
        jq.retry_count,
        jq.max_retries,
        jq.user_id
    INTO v_job
    FROM job_queue jq
    WHERE jq.job_id = p_job_id;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'Job not found');
    END IF;
    
    v_retry_count := v_job.retry_count;
    v_max_retries := v_job.max_retries;
    v_queue_name := v_job.queue_name;
    v_payload := v_job.payload;
    v_user_id := v_job.user_id;
    
    -- Determine if should retry
    IF p_should_retry AND v_retry_count < v_max_retries THEN
        -- Increment retry count and reset to pending
        UPDATE job_queue
        SET 
            status = 'pending',
            retry_count = v_retry_count + 1,
            error = p_error_message,
            updated_at = NOW()
        WHERE job_id = p_job_id;
        
        v_final_status := 'retrying';
        
        RETURN jsonb_build_object(
            'status', 'retrying',
            'retry_count', v_retry_count + 1,
            'max_retries', v_max_retries
        );
    ELSE
        -- Max retries exceeded or should not retry - move to dead letter queue
        UPDATE job_queue
        SET 
            status = 'failed',
            error = p_error_message,
            updated_at = NOW()
        WHERE job_id = p_job_id;
        
        -- Insert into dead letter queue
        INSERT INTO dead_letter_queue (
            job_id,
            queue_name,
            payload,
            error_message,
            error_stack,
            retry_count,
            max_retries,
            status,
            metadata,
            user_id
        ) VALUES (
            p_job_id,
            v_queue_name,
            v_payload,
            p_error_message,
            p_error_stack,
            v_retry_count,
            v_max_retries,
            'failed',
            p_metadata,
            v_user_id
        )
        ON CONFLICT DO NOTHING; -- Prevent duplicate entries
        
        v_final_status := 'failed';
        
        RETURN jsonb_build_object(
            'status', 'failed',
            'retry_count', v_retry_count,
            'max_retries', v_max_retries,
            'moved_to_dlq', true
        );
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in fail_job_with_dlq: %', SQLERRM;
        RETURN jsonb_build_object('error', SQLERRM);
END;
$$;

COMMENT ON FUNCTION fail_job_with_dlq IS 'Enhanced fail_job that automatically moves to dead letter queue after max retries';

-- ============================================================================
-- FUNCTION TO REPROCESS DEAD LETTER QUEUE ITEM
-- ============================================================================

CREATE OR REPLACE FUNCTION reprocess_dlq_item(
    p_dlq_id UUID,
    p_new_queue_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_dlq RECORD;
    v_new_job_id TEXT;
BEGIN
    -- Get DLQ item
    SELECT * INTO v_dlq
    FROM dead_letter_queue
    WHERE id = p_dlq_id
        AND status = 'failed';
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'DLQ item not found or already processed');
    END IF;
    
    -- Generate new job ID
    v_new_job_id := gen_random_uuid()::text;
    
    -- Insert back into job queue
    INSERT INTO job_queue (
        job_id,
        queue_name,
        payload,
        status,
        priority,
        max_retries,
        retry_count,
        user_id,
        expires_at
    ) VALUES (
        v_new_job_id,
        COALESCE(p_new_queue_name, v_dlq.queue_name),
        v_dlq.payload,
        'pending',
        5, -- Default priority
        v_dlq.max_retries,
        0, -- Reset retry count
        v_dlq.user_id,
        NOW() + INTERVAL '24 hours'
    );
    
    -- Update DLQ item status
    UPDATE dead_letter_queue
    SET 
        status = 'recovered',
        updated_at = NOW(),
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
            'reprocessed_job_id', v_new_job_id,
            'reprocessed_at', NOW()
        )
    WHERE id = p_dlq_id;
    
    RETURN jsonb_build_object(
        'status', 'reprocessed',
        'new_job_id', v_new_job_id,
        'queue_name', COALESCE(p_new_queue_name, v_dlq.queue_name)
    );
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in reprocess_dlq_item: %', SQLERRM;
        RETURN jsonb_build_object('error', SQLERRM);
END;
$$;

COMMENT ON FUNCTION reprocess_dlq_item IS 'Reprocesses a failed job from the dead letter queue';

-- ============================================================================
-- FUNCTION TO RECORD PERFORMANCE METRICS
-- ============================================================================

CREATE OR REPLACE FUNCTION record_performance_metric(
    p_metric_type TEXT,
    p_metric_name TEXT,
    p_value NUMERIC,
    p_tags JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_metric_id UUID;
BEGIN
    INSERT INTO performance_metrics (
        metric_type,
        metric_name,
        value,
        tags,
        timestamp
    ) VALUES (
        p_metric_type,
        p_metric_name,
        p_value,
        p_tags,
        NOW()
    )
    RETURNING id INTO v_metric_id;
    
    RETURN v_metric_id;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error recording performance metric: %', SQLERRM;
        RETURN NULL;
END;
$$;

COMMENT ON FUNCTION record_performance_metric IS 'Records a performance metric for monitoring';

-- ============================================================================
-- FUNCTION TO GET DLQ STATISTICS
-- ============================================================================

CREATE OR REPLACE FUNCTION get_dlq_stats(
    p_queue_name TEXT DEFAULT NULL,
    p_hours_back INTEGER DEFAULT 24
)
RETURNS TABLE (
    queue_name TEXT,
    total_failed BIGINT,
    total_recovered BIGINT,
    total_retrying BIGINT,
    oldest_failure TIMESTAMPTZ,
    newest_failure TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(dlq.queue_name, 'all')::TEXT as queue_name,
        COUNT(*) FILTER (WHERE dlq.status = 'failed')::BIGINT as total_failed,
        COUNT(*) FILTER (WHERE dlq.status = 'recovered')::BIGINT as total_recovered,
        COUNT(*) FILTER (WHERE dlq.status = 'retrying')::BIGINT as total_retrying,
        MIN(dlq.failed_at) FILTER (WHERE dlq.failed_at > NOW() - (p_hours_back || ' hours')::INTERVAL) as oldest_failure,
        MAX(dlq.failed_at) FILTER (WHERE dlq.failed_at > NOW() - (p_hours_back || ' hours')::INTERVAL) as newest_failure
    FROM dead_letter_queue dlq
    WHERE (p_queue_name IS NULL OR dlq.queue_name = p_queue_name)
        AND dlq.failed_at > NOW() - (p_hours_back || ' hours')::INTERVAL
    GROUP BY ROLLUP(dlq.queue_name);
END;
$$;

COMMENT ON FUNCTION get_dlq_stats IS 'Get statistics about dead letter queue items';

-- ============================================================================
-- FUNCTION TO GET PERFORMANCE METRICS SUMMARY
-- ============================================================================

CREATE OR REPLACE FUNCTION get_performance_metrics_summary(
    p_metric_type TEXT,
    p_metric_name TEXT DEFAULT NULL,
    p_hours_back INTEGER DEFAULT 24
)
RETURNS TABLE (
    metric_type TEXT,
    metric_name TEXT,
    avg_value NUMERIC,
    min_value NUMERIC,
    max_value NUMERIC,
    p50_value NUMERIC,
    p95_value NUMERIC,
    p99_value NUMERIC,
    count BIGINT
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    RETURN QUERY
    WITH stats AS (
        SELECT 
            pm.metric_type,
            pm.metric_name,
            pm.value,
            ROW_NUMBER() OVER (PARTITION BY pm.metric_type, pm.metric_name ORDER BY pm.value) as rn,
            COUNT(*) OVER (PARTITION BY pm.metric_type, pm.metric_name) as total_count
        FROM performance_metrics pm
        WHERE pm.metric_type = p_metric_type
            AND (p_metric_name IS NULL OR pm.metric_name = p_metric_name)
            AND pm.timestamp > NOW() - (p_hours_back || ' hours')::INTERVAL
    ),
    percentiles AS (
        SELECT 
            metric_type,
            metric_name,
            AVG(value) as avg_value,
            MIN(value) as min_value,
            MAX(value) as max_value,
            PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY value) as p50_value,
            PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY value) as p95_value,
            PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY value) as p99_value,
            COUNT(*) as count
        FROM stats
        GROUP BY metric_type, metric_name
    )
    SELECT 
        p.metric_type,
        p.metric_name,
        ROUND(p.avg_value, 2) as avg_value,
        ROUND(p.min_value, 2) as min_value,
        ROUND(p.max_value, 2) as max_value,
        ROUND(p.p50_value, 2) as p50_value,
        ROUND(p.p95_value, 2) as p95_value,
        ROUND(p.p99_value, 2) as p99_value,
        p.count
    FROM percentiles p;
END;
$$;

COMMENT ON FUNCTION get_performance_metrics_summary IS 'Get performance metrics summary with percentiles';

-- ============================================================================
-- CLEANUP FUNCTION FOR OLD METRICS
-- ============================================================================

CREATE OR REPLACE FUNCTION cleanup_old_metrics(days_to_keep INTEGER DEFAULT 30)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM performance_metrics
    WHERE timestamp < NOW() - (days_to_keep || ' days')::INTERVAL;
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION cleanup_old_metrics IS 'Cleans up old performance metrics (default: 30 days)';

-- ============================================================================
-- RLS POLICIES FOR NEW TABLES
-- ============================================================================

-- Enable RLS on dead_letter_queue
ALTER TABLE dead_letter_queue ENABLE ROW LEVEL SECURITY;

-- Users can view their own DLQ items
CREATE POLICY "Users can view own DLQ items" ON dead_letter_queue
    FOR SELECT
    USING (auth.uid() = user_id OR auth.role() = 'service_role');

-- Service role has full access
CREATE POLICY "Service role has full DLQ access" ON dead_letter_queue
    FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');

-- Enable RLS on performance_metrics (read-only for users)
ALTER TABLE performance_metrics ENABLE ROW LEVEL SECURITY;

-- Users can view metrics (for monitoring their own operations)
CREATE POLICY "Users can view metrics" ON performance_metrics
    FOR SELECT
    USING (
        auth.role() = 'service_role' OR
        (tags->>'user_id')::uuid = auth.uid()
    );

-- Service role has full access
CREATE POLICY "Service role has full metrics access" ON performance_metrics
    FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

-- Additional composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_dlq_queue_status_failed_at 
    ON dead_letter_queue(queue_name, status, failed_at DESC) 
    WHERE status = 'failed';

CREATE INDEX IF NOT EXISTS idx_metrics_type_name_timestamp 
    ON performance_metrics(metric_type, metric_name, timestamp DESC);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Auto-update updated_at on dead_letter_queue
CREATE TRIGGER update_dlq_updated_at
    BEFORE UPDATE ON dead_letter_queue
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TRIGGER update_dlq_updated_at ON dead_letter_queue IS 'Auto-updates updated_at timestamp';

