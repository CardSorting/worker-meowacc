-- Migration: Create base tables for Supabase queue and job tracking
-- Created: 2024
-- Description: Creates all tables needed for job queue, status tracking, idempotency, and metadata

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- Table: jobs
-- Purpose: Stores job status, progress, and results
-- ============================================================================
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
    type TEXT CHECK (type IN ('analyze', 'generate')),
    result JSONB,
    error TEXT,
    progress JSONB,
    correlation_id TEXT,
    message_id TEXT,
    delivery_tag INTEGER,
    queue_position INTEGER DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    retry_count INTEGER DEFAULT 0,
    api_call_duration INTEGER, -- milliseconds
    total_duration INTEGER, -- milliseconds
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL
);

-- Indexes for jobs table
CREATE INDEX IF NOT EXISTS idx_jobs_job_id ON jobs(job_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_type ON jobs(type);
CREATE INDEX IF NOT EXISTS idx_jobs_correlation_id ON jobs(correlation_id);
CREATE INDEX IF NOT EXISTS idx_jobs_expires_at ON jobs(expires_at);
CREATE INDEX IF NOT EXISTS idx_jobs_status_type ON jobs(status, type);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);

-- ============================================================================
-- Table: job_queue
-- Purpose: Queue for pending jobs waiting to be processed
-- ============================================================================
CREATE TABLE IF NOT EXISTS job_queue (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id TEXT NOT NULL UNIQUE,
    queue_name TEXT NOT NULL CHECK (queue_name IN ('ai.analyze', 'ai.generate')),
    payload JSONB NOT NULL,
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 0 AND priority <= 10),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    idempotency_key TEXT UNIQUE,
    correlation_id TEXT,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    worker_id TEXT,
    locked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- Indexes for job_queue table
CREATE INDEX IF NOT EXISTS idx_job_queue_job_id ON job_queue(job_id);
CREATE INDEX IF NOT EXISTS idx_job_queue_idempotency_key ON job_queue(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_job_queue_queue_name_status ON job_queue(queue_name, status);
CREATE INDEX IF NOT EXISTS idx_job_queue_status_priority ON job_queue(status, priority);
CREATE INDEX IF NOT EXISTS idx_job_queue_expires_at ON job_queue(expires_at);
CREATE INDEX IF NOT EXISTS idx_job_queue_correlation_id ON job_queue(correlation_id);
-- Composite index for efficient dequeue operations
-- Note: Cannot use NOW() in index predicate (not IMMUTABLE), so we index on status only
-- The expires_at check will be done in the query
CREATE INDEX IF NOT EXISTS idx_job_queue_dequeue ON job_queue(queue_name, status, priority DESC, created_at ASC) 
    WHERE status = 'pending';

-- ============================================================================
-- Table: idempotency_keys
-- Purpose: Maps idempotency keys to job IDs for deduplication
-- ============================================================================
CREATE TABLE IF NOT EXISTS idempotency_keys (
    key_hash TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for idempotency_keys table
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_job_id ON idempotency_keys(job_id);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys(expires_at);

-- ============================================================================
-- Table: job_metadata
-- Purpose: Additional job metadata
-- ============================================================================
CREATE TABLE IF NOT EXISTS job_metadata (
    job_id TEXT PRIMARY KEY,
    metadata JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for job_metadata table
CREATE INDEX IF NOT EXISTS idx_job_metadata_expires_at ON job_metadata(expires_at);
-- GIN index for JSONB queries
CREATE INDEX IF NOT EXISTS idx_job_metadata_metadata ON job_metadata USING GIN (metadata);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_metadata ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Service role bypasses RLS automatically
-- For anon/authenticated roles, you can add policies here if needed
-- For now, service role is used which bypasses RLS

-- ============================================================================
-- Automatic cleanup function (runs periodically)
-- ============================================================================
CREATE OR REPLACE FUNCTION cleanup_expired_rows()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Delete expired jobs
    DELETE FROM jobs WHERE expires_at < NOW();
    
    -- Delete expired queue entries
    DELETE FROM job_queue WHERE expires_at < NOW();
    
    -- Delete expired idempotency keys
    DELETE FROM idempotency_keys WHERE expires_at < NOW();
    
    -- Delete expired metadata
    DELETE FROM job_metadata WHERE expires_at < NOW();
END;
$$;

-- ============================================================================
-- Updated timestamp trigger
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to job_queue
CREATE TRIGGER update_job_queue_updated_at
    BEFORE UPDATE ON job_queue
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE jobs IS 'Stores job status, progress, and results';
COMMENT ON TABLE job_queue IS 'Queue for pending jobs waiting to be processed';
COMMENT ON TABLE idempotency_keys IS 'Maps idempotency keys to job IDs for deduplication';
COMMENT ON TABLE job_metadata IS 'Additional job metadata';

COMMENT ON COLUMN jobs.version IS 'Optimistic locking version number';
COMMENT ON COLUMN jobs.expires_at IS 'TTL for automatic cleanup';
COMMENT ON COLUMN job_queue.priority IS 'Job priority 0-10, higher = more priority';
COMMENT ON COLUMN job_queue.expires_at IS 'TTL for automatic cleanup';

