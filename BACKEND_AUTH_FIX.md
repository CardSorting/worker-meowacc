# Backend Authentication Fix

## Issue Summary

The backend was experiencing 401 (Unauthorized) errors when trying to access Supabase tables, preventing job creation and tracking. This caused the frontend to receive job IDs that didn't exist in the database, resulting in "Job not found" errors.

## Root Cause

The Supabase client connection test was not properly detecting and reporting authentication failures (401 errors). When the service_role key was missing or incorrect, the error was being silently ignored or not properly handled.

## Fixes Applied

### 1. Enhanced Connection Test Error Handling
- **File**: `src/services/supabase.ts` (lines 177-200)
- **Change**: Added explicit detection and handling of 401 authentication errors
- **Impact**: Now properly throws descriptive errors when authentication fails

### 2. Improved Error Logging
- **File**: `src/services/supabase.ts` (lines 197-230)
- **Change**: Added detailed logging for authentication failures with diagnostics
- **Impact**: Makes it easier to identify when the service_role key is missing or incorrect

### 3. Service Role Key Validation
- **File**: `src/services/supabase.ts` (lines 77-85)
- **Change**: Added validation to check if service_role key is properly configured
- **Impact**: Early detection of configuration issues

### 4. Enhanced Health Check Error Reporting
- **File**: `src/services/supabase.ts` (lines 506-540)
- **Change**: Added specific handling for 401 errors in health checks
- **Impact**: Better error messages when authentication fails during health checks

## Verification Steps

### 1. Check Environment Variables
Verify that the following environment variables are set in your deployment:

```bash
SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
```

**Important**: The `SUPABASE_SERVICE_ROLE_KEY` must be the **service_role** key, not the anon key. The service_role key:
- Is much longer (typically 200+ characters)
- Starts with `eyJ` (JWT format)
- Has full database access and bypasses RLS

### 2. Verify Key in Supabase Dashboard
1. Go to your Supabase project dashboard
2. Navigate to Settings → API
3. Copy the **service_role** key (not the anon key)
4. Ensure this key is set in your backend environment variables

### 3. Test Backend Connection
After deploying, check the backend logs for:
- ✅ `Connected to Supabase` - indicates successful connection
- ❌ `Supabase authentication failed (401 Unauthorized)` - indicates key issue

### 4. Monitor API Logs
Check Supabase API logs via MCP or dashboard:
- Should see successful requests (200 status)
- Should NOT see 401 errors from your backend IPs

## Expected Behavior After Fix

1. **On Startup**: Backend will validate the service_role key and log clear errors if missing/invalid
2. **On Job Creation**: Authentication errors will be caught and logged with detailed diagnostics
3. **On Health Checks**: 401 errors will be specifically identified and reported
4. **Error Messages**: Will include actionable information about what to check

## Troubleshooting

### If you still see 401 errors:

1. **Verify the key is correct**:
   ```bash
   # Check the key length (should be 200+ characters)
   echo $SUPABASE_SERVICE_ROLE_KEY | wc -c
   ```

2. **Verify it's the service_role key, not anon**:
   - Service role key is much longer
   - Anon key is shorter and has limited permissions

3. **Check for whitespace/encoding issues**:
   - Ensure no extra spaces or newlines
   - Ensure proper encoding (UTF-8)

4. **Verify RLS policies**:
   - Service role should bypass RLS automatically
   - Check that `create_job_atomically` function has `SECURITY DEFINER`

5. **Check backend logs**:
   - Look for the new detailed error messages
   - They will indicate if the key is configured, its length, and prefix

## Related Files

- `src/services/supabase.ts` - Main Supabase service with authentication fixes
- `src/services/idempotency.ts` - Uses Supabase client for job creation
- `src/services/jobStatus.ts` - Uses Supabase client for job queries
- `src/services/queue.ts` - Uses Supabase client for queue operations

## Next Steps

1. Deploy the updated backend code
2. Verify environment variables are set correctly
3. Monitor logs for authentication success/failure
4. Test job creation to ensure it works end-to-end

