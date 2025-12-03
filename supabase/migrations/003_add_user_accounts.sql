-- Migration: Add user accounts and link jobs/files to users
-- Created: 2024
-- Description: Adds user profiles table, links jobs to users, and adds file storage tracking

-- ============================================================================
-- Table: user_profiles
-- Purpose: Extended user profile information (Supabase Auth handles auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE,
    display_name TEXT,
    avatar_url TEXT,
    storage_quota_bytes BIGINT DEFAULT 10737418240, -- 10GB default
    storage_used_bytes BIGINT DEFAULT 0,
    file_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for user_profiles
CREATE INDEX IF NOT EXISTS idx_user_profiles_username ON user_profiles(username);
CREATE INDEX IF NOT EXISTS idx_user_profiles_created_at ON user_profiles(created_at);

-- ============================================================================
-- Table: user_files
-- Purpose: Track files uploaded by users to Supabase Storage
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL UNIQUE, -- Path in Supabase Storage bucket
    file_size BIGINT NOT NULL,
    content_type TEXT NOT NULL,
    storage_bucket TEXT NOT NULL DEFAULT 'archive',
    public_url TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

-- Indexes for user_files
CREATE INDEX IF NOT EXISTS idx_user_files_user_id ON user_files(user_id);
CREATE INDEX IF NOT EXISTS idx_user_files_file_path ON user_files(file_path);
CREATE INDEX IF NOT EXISTS idx_user_files_created_at ON user_files(created_at);
CREATE INDEX IF NOT EXISTS idx_user_files_expires_at ON user_files(expires_at);
CREATE INDEX IF NOT EXISTS idx_user_files_storage_bucket ON user_files(storage_bucket);

-- ============================================================================
-- Update jobs table to include user_id
-- ============================================================================
ALTER TABLE jobs 
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_user_id ON jobs(user_id);

-- ============================================================================
-- Update job_queue to include user_id
-- ============================================================================
ALTER TABLE job_queue 
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_job_queue_user_id ON job_queue(user_id);

-- ============================================================================
-- Function: update_user_storage_stats
-- Purpose: Update user storage statistics when files are added/removed
-- ============================================================================
CREATE OR REPLACE FUNCTION update_user_storage_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Add file size and increment count
        UPDATE user_profiles
        SET 
            storage_used_bytes = storage_used_bytes + NEW.file_size,
            file_count = file_count + 1,
            updated_at = NOW()
        WHERE id = NEW.user_id;
        
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        -- Subtract file size and decrement count
        UPDATE user_profiles
        SET 
            storage_used_bytes = GREATEST(0, storage_used_bytes - OLD.file_size),
            file_count = GREATEST(0, file_count - 1),
            updated_at = NOW()
        WHERE id = OLD.user_id;
        
        RETURN OLD;
    END IF;
    
    RETURN NULL;
END;
$$;

-- Trigger to update storage stats
DROP TRIGGER IF EXISTS trigger_update_user_storage_stats ON user_files;
CREATE TRIGGER trigger_update_user_storage_stats
    AFTER INSERT OR DELETE ON user_files
    FOR EACH ROW
    EXECUTE FUNCTION update_user_storage_stats();

-- ============================================================================
-- Function: create_user_profile
-- Purpose: Automatically create user profile when user signs up
-- ============================================================================
CREATE OR REPLACE FUNCTION create_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO user_profiles (id, username, display_name)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'username', 'user_' || substr(NEW.id::text, 1, 8)),
        COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email)
    )
    ON CONFLICT (id) DO NOTHING;
    
    RETURN NEW;
END;
$$;

-- Trigger to create profile on user signup
DROP TRIGGER IF EXISTS trigger_create_user_profile ON auth.users;
CREATE TRIGGER trigger_create_user_profile
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION create_user_profile();

-- ============================================================================
-- Function: get_user_storage_quota
-- Purpose: Get user storage quota and usage
-- ============================================================================
CREATE OR REPLACE FUNCTION get_user_storage_quota(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_profile RECORD;
BEGIN
    SELECT 
        storage_quota_bytes,
        storage_used_bytes,
        file_count,
        (storage_quota_bytes - storage_used_bytes) as available_bytes
    INTO v_profile
    FROM user_profiles
    WHERE id = p_user_id;
    
    IF v_profile IS NULL THEN
        RETURN jsonb_build_object(
            'error', 'User profile not found'
        );
    END IF;
    
    RETURN jsonb_build_object(
        'quota_bytes', v_profile.storage_quota_bytes,
        'used_bytes', v_profile.storage_used_bytes,
        'available_bytes', v_profile.available_bytes,
        'file_count', v_profile.file_count,
        'usage_percent', ROUND((v_profile.storage_used_bytes::NUMERIC / NULLIF(v_profile.storage_quota_bytes, 0) * 100)::NUMERIC, 2)
    );
END;
$$;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on new tables
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_files ENABLE ROW LEVEL SECURITY;

-- User profiles: Users can read their own profile, update their own profile
CREATE POLICY "Users can view own profile"
    ON user_profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON user_profiles FOR UPDATE
    USING (auth.uid() = id);

-- User files: Users can manage their own files
CREATE POLICY "Users can view own files"
    ON user_files FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own files"
    ON user_files FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own files"
    ON user_files FOR DELETE
    USING (auth.uid() = user_id);

-- Service role bypasses RLS automatically

-- ============================================================================
-- Updated timestamp trigger for user_profiles
-- ============================================================================
CREATE TRIGGER update_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE user_profiles IS 'Extended user profile information linked to auth.users';
COMMENT ON TABLE user_files IS 'Tracks files uploaded by users to Supabase Storage';
COMMENT ON COLUMN user_profiles.storage_quota_bytes IS 'Total storage quota in bytes (default 10GB)';
COMMENT ON COLUMN user_profiles.storage_used_bytes IS 'Current storage usage in bytes';
COMMENT ON FUNCTION get_user_storage_quota IS 'Returns user storage quota and usage statistics';

