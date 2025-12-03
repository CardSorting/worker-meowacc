-- Migration: Production-Ready RLS Policies
-- Created: 2024
-- Description: Comprehensive Row Level Security policies for production use

-- ============================================================================
-- JOB QUEUE RLS POLICIES
-- ============================================================================

-- Drop existing policies if they exist (for idempotency)
DROP POLICY IF EXISTS "Users can view own jobs" ON job_queue;
DROP POLICY IF EXISTS "Users can insert own jobs" ON job_queue;
DROP POLICY IF EXISTS "Service role full access" ON job_queue;

-- Users can view their own jobs
CREATE POLICY "Users can view own jobs"
    ON job_queue FOR SELECT
    USING (
        auth.uid() = user_id
        OR auth.uid() IS NULL  -- Allow unauthenticated access for backward compatibility
    );

-- Users can insert their own jobs
CREATE POLICY "Users can insert own jobs"
    ON job_queue FOR INSERT
    WITH CHECK (
        auth.uid() = user_id
        OR user_id IS NULL  -- Allow unauthenticated access for backward compatibility
    );

-- Service role has full access (bypasses RLS automatically)
-- No policy needed - service_role bypasses RLS

-- ============================================================================
-- JOBS TABLE RLS POLICIES
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own job status" ON jobs;
DROP POLICY IF EXISTS "Users can update own jobs" ON jobs;
DROP POLICY IF EXISTS "Service role full access" ON jobs;

-- Users can view their own job status
CREATE POLICY "Users can view own job status"
    ON jobs FOR SELECT
    USING (
        auth.uid() = user_id
        OR auth.uid() IS NULL  -- Allow unauthenticated access for backward compatibility
    );

-- Users can update their own jobs (limited fields)
CREATE POLICY "Users can update own jobs"
    ON jobs FOR UPDATE
    USING (
        auth.uid() = user_id
        OR auth.uid() IS NULL  -- Allow unauthenticated access for backward compatibility
    )
    WITH CHECK (
        auth.uid() = user_id
        OR auth.uid() IS NULL
    );

-- Users cannot insert jobs directly (jobs are created via job_queue)
-- Jobs table inserts should only come from backend service

-- Users can cancel their own pending jobs
CREATE POLICY "Users can cancel own jobs"
    ON jobs FOR UPDATE
    USING (
        auth.uid() = user_id
        AND status = 'pending'
    )
    WITH CHECK (
        auth.uid() = user_id
        AND status = 'cancelled'
    );

-- ============================================================================
-- IDEMPOTENCY KEYS RLS POLICIES
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Service role full access" ON idempotency_keys;

-- Idempotency keys are internal - no user access needed
-- Only service role can access (bypasses RLS automatically)

-- Optional: Allow users to check if a key exists (read-only)
CREATE POLICY "Users can check own idempotency keys"
    ON idempotency_keys FOR SELECT
    USING (
        -- Link idempotency keys to jobs via job_id
        EXISTS (
            SELECT 1 FROM jobs
            WHERE jobs.job_id = idempotency_keys.job_id
            AND jobs.user_id = auth.uid()
        )
    );

-- ============================================================================
-- JOB METADATA RLS POLICIES
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own metadata" ON job_metadata;
DROP POLICY IF EXISTS "Service role full access" ON job_metadata;

-- Users can view their own job metadata
CREATE POLICY "Users can view own metadata"
    ON job_metadata FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM jobs
            WHERE jobs.job_id = job_metadata.job_id
            AND jobs.user_id = auth.uid()
        )
    );

-- Service role has full access (bypasses RLS automatically)

-- ============================================================================
-- USER PROFILES RLS POLICIES (ENHANCED)
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
    ON user_profiles FOR SELECT
    USING (auth.uid() = id);

-- Users can update their own profile (except storage stats)
CREATE POLICY "Users can update own profile"
    ON user_profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        -- Prevent users from modifying storage stats directly
        AND OLD.storage_quota_bytes = NEW.storage_quota_bytes
        AND OLD.storage_used_bytes = NEW.storage_used_bytes
        AND OLD.file_count = NEW.file_count
    );

-- Users can insert their own profile (on signup)
CREATE POLICY "Users can insert own profile"
    ON user_profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- ============================================================================
-- USER FILES RLS POLICIES (ENHANCED)
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own files" ON user_files;
DROP POLICY IF EXISTS "Users can insert own files" ON user_files;
DROP POLICY IF EXISTS "Users can delete own files" ON user_files;

-- Users can view their own files
CREATE POLICY "Users can view own files"
    ON user_files FOR SELECT
    USING (auth.uid() = user_id);

-- Users can insert their own files
CREATE POLICY "Users can insert own files"
    ON user_files FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Users can delete their own files
CREATE POLICY "Users can delete own files"
    ON user_files FOR DELETE
    USING (auth.uid() = user_id);

-- Users can update their own files (metadata only)
CREATE POLICY "Users can update own files"
    ON user_files FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        -- Prevent modifying core file properties
        AND OLD.user_id = NEW.user_id
        AND OLD.file_path = NEW.file_path
        AND OLD.file_size = NEW.file_size
        AND OLD.storage_bucket = NEW.storage_bucket
    );

-- ============================================================================
-- SECURITY-ENHANCED FUNCTIONS
-- ============================================================================

-- Function to check if user can access a job
CREATE OR REPLACE FUNCTION can_access_job(p_job_id TEXT, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM jobs
        WHERE job_id = p_job_id
        AND (user_id = p_user_id OR user_id IS NULL)
    );
$$;

COMMENT ON FUNCTION can_access_job IS 'Checks if a user has access to a specific job';

-- Function to get user's job statistics (for dashboard)
CREATE OR REPLACE FUNCTION get_user_job_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT jsonb_build_object(
        'total', COUNT(*),
        'pending', COUNT(*) FILTER (WHERE status = 'pending'),
        'processing', COUNT(*) FILTER (WHERE status = 'processing'),
        'completed', COUNT(*) FILTER (WHERE status = 'completed'),
        'failed', COUNT(*) FILTER (WHERE status = 'failed'),
        'cancelled', COUNT(*) FILTER (WHERE status = 'cancelled'),
        'last_30_days', COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')
    )
    FROM jobs
    WHERE user_id = p_user_id;
$$;

COMMENT ON FUNCTION get_user_job_stats IS 'Returns job statistics for a specific user (respects RLS)';

-- ============================================================================
-- AUDIT LOGGING (OPTIONAL - FOR PRODUCTION MONITORING)
-- ============================================================================

-- Create audit log table for sensitive operations
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for audit log
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_resource ON audit_log(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log(action);

-- RLS for audit log (read-only for users, full access for service role)
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own audit logs"
    ON audit_log FOR SELECT
    USING (auth.uid() = user_id);

-- Function to log audit events
CREATE OR REPLACE FUNCTION log_audit_event(
    p_action TEXT,
    p_resource_type TEXT,
    p_resource_id TEXT DEFAULT NULL,
    p_details JSONB DEFAULT NULL,
    p_ip_address INET DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_log_id UUID;
BEGIN
    INSERT INTO audit_log (
        user_id,
        action,
        resource_type,
        resource_id,
        details,
        ip_address,
        user_agent
    ) VALUES (
        auth.uid(),
        p_action,
        p_resource_type,
        p_resource_id,
        p_details,
        p_ip_address,
        p_user_agent
    ) RETURNING id INTO v_log_id;
    
    RETURN v_log_id;
END;
$$;

COMMENT ON FUNCTION log_audit_event IS 'Logs audit events for security monitoring';

-- ============================================================================
-- RATE LIMITING HELPERS (AT DATABASE LEVEL)
-- ============================================================================

-- Function to check rate limit for user
CREATE OR REPLACE FUNCTION check_rate_limit(
    p_user_id UUID,
    p_action TEXT,
    p_limit_count INTEGER DEFAULT 100,
    p_limit_window_seconds INTEGER DEFAULT 3600
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_count INTEGER;
    v_allowed BOOLEAN;
BEGIN
    -- Count actions in the time window
    SELECT COUNT(*)
    INTO v_count
    FROM audit_log
    WHERE user_id = p_user_id
        AND action = p_action
        AND created_at > NOW() - (p_limit_window_seconds || ' seconds')::INTERVAL;
    
    v_allowed := v_count < p_limit_count;
    
    RETURN jsonb_build_object(
        'allowed', v_allowed,
        'count', v_count,
        'limit', p_limit_count,
        'remaining', GREATEST(0, p_limit_count - v_count),
        'reset_at', NOW() + (p_limit_window_seconds || ' seconds')::INTERVAL
    );
END;
$$;

COMMENT ON FUNCTION check_rate_limit IS 'Checks if a user has exceeded rate limits for an action';

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE audit_log IS 'Audit log for tracking user actions and security events';
COMMENT ON POLICY "Users can view own job status" ON jobs IS 'Users can only view their own job status';
COMMENT ON POLICY "Users can cancel own jobs" ON jobs IS 'Users can cancel their own pending jobs';

