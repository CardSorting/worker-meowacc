# Migration from Backblaze B2 to Supabase Storage

This document describes the migration from Backblaze B2 to Supabase Storage with user accounts.

## Overview

The backend has been upgraded to:
- ✅ Use Supabase Storage instead of Backblaze B2
- ✅ Add user accounts with Supabase Auth
- ✅ Link all files and jobs to users
- ✅ Track storage quotas per user
- ✅ Provide user profile management

## Breaking Changes

### Authentication Required
- **All file uploads now require authentication** via Supabase Auth
- Use `Authorization: Bearer <token>` header
- Users must sign up/login through Supabase Auth

### API Changes
- `/v1/archive` now requires authentication
- New endpoints added:
  - `GET /v1/user/profile` - Get user profile
  - `PUT /v1/user/profile` - Update user profile
  - `GET /v1/user/files` - List user's files
  - `GET /v1/user/storage` - Get storage quota
  - `DELETE /v1/user/files/:fileId` - Delete file

### Environment Variables
- Removed all `B2_*` environment variables
- Now requires:
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `SUPABASE_STORAGE_BUCKET` (optional, defaults to 'archive')

## Migration Steps

### 1. Run Database Migrations

Apply the new migration for user accounts:

```bash
# Using MCP (recommended)
./supabase/run-migrations-mcp.sh

# Or manually via Supabase Dashboard SQL Editor
# Run: supabase/migrations/003_add_user_accounts.sql
```

### 2. Create Supabase Storage Bucket

1. Go to Supabase Dashboard → Storage
2. Click "New bucket"
3. Name: `archive`
4. Public bucket: ✅ (or private, depending on your needs)
5. Click "Create bucket"

### 3. Set Up Supabase Auth

1. Go to Supabase Dashboard → Authentication
2. Configure your authentication providers (Email, OAuth, etc.)
3. Set up email templates if needed

### 4. Update Environment Variables

Remove all B2 variables and add Supabase variables:

```bash
# Remove these:
# B2_KEY_ID
# B2_APP_KEY
# B2_BUCKET_ID
# B2_BUCKET
# B2_ENDPOINT
# B2_REGION
# B2_PUBLIC_URL

# Add these:
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=archive  # Optional, defaults to 'archive'
```

### 5. Update Deployment Scripts

Update `deploy.sh` to remove B2 secrets and add Supabase variables:

```bash
# Remove B2 secret checks
# Add Supabase environment variables
```

### 6. Update Frontend

Update your frontend to:
1. Use Supabase Auth for authentication
2. Include `Authorization: Bearer <token>` header in requests
3. Handle new user endpoints
4. Update file upload to use authenticated endpoint

Example frontend code:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Sign up
const { data: authData, error: authError } = await supabase.auth.signUp({
  email: 'user@example.com',
  password: 'password123',
});

// Sign in
const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password123',
});

// Get session token
const { data: { session } } = await supabase.auth.getSession();
const token = session?.access_token;

// Upload file with authentication
const formData = new FormData();
formData.append('file', file);

const response = await fetch('https://your-api.com/v1/archive', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
  },
  body: formData,
});
```

## Storage Quota

Each user has a default storage quota of 10GB. This can be customized in the `user_profiles` table.

To update a user's quota:

```sql
UPDATE user_profiles
SET storage_quota_bytes = 21474836480  -- 20GB
WHERE id = 'user-uuid';
```

## File Organization

Files are now organized by user:
```
archive/
  {userId}/
    YYYY-MM-DD/
      {timestamp}-{random}.{ext}
```

## Data Migration (Optional)

If you have existing files in Backblaze B2 that need to be migrated:

1. Export file list from B2
2. Download files from B2
3. Upload to Supabase Storage using the new API
4. Update database records

**Note**: This is optional and only needed if you have existing production data.

## Rollback

If you need to rollback:

1. Restore previous code version
2. Restore B2 environment variables
3. Revert database migration (drop new tables/columns)

**Warning**: Rolling back will lose all user account data and file associations.

## Testing

1. Test user signup/login
2. Test file upload with authentication
3. Test file listing
4. Test storage quota enforcement
5. Test file deletion
6. Test job creation with user context

## Support

For issues or questions:
- Check Supabase documentation: https://supabase.com/docs
- Review migration logs
- Check application logs for errors

