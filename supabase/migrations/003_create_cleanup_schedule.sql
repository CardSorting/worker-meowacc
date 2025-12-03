-- Migration: Set up automatic cleanup for expired rows
-- Created: 2024
-- Description: Creates a scheduled job to clean up expired rows

-- Note: Supabase uses pg_cron extension for scheduled jobs
-- This migration assumes pg_cron is available

-- Enable pg_cron extension if available
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule cleanup to run every hour
-- This will delete all expired rows from all tables
SELECT cron.schedule(
    'cleanup-expired-jobs',
    '0 * * * *', -- Every hour at minute 0
    $$
    SELECT cleanup_expired_rows();
    $$
);

-- Alternative: If pg_cron is not available, you can:
-- 1. Use Supabase Edge Function with cron trigger
-- 2. Use external cron job calling cleanup endpoint
-- 3. Use Supabase Database Webhooks with scheduled triggers

COMMENT ON FUNCTION cleanup_expired_rows() IS 'Deletes expired rows from all job-related tables. Should be run periodically.';

-- ============================================================================
-- Manual cleanup function (can be called on-demand)
-- ============================================================================

-- You can also call this manually:
-- SELECT cleanup_expired_rows();

