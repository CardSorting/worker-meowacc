# Backend Health Check Fix

## Issue
The backend health check was failing silently, causing job submissions to fail with "Job queue is temporarily unavailable" errors.

## Root Cause
The `SupabaseService.isHealthy()` method was:
1. Not properly checking for query errors in the response
2. Not waiting for async connection to be established
3. Silently catching all errors without logging details
4. Returning false without indicating why

## Fixes Applied

### 1. Improved Health Check Error Handling
**File**: `src/services/supabase.ts`

**Changes**:
- Added proper error checking for Supabase query responses
- Added detailed error logging with error codes, messages, and hints
- Added environment variable validation with clear warnings
- Created `getInstanceAsync()` method to properly wait for connection establishment

**Before**:
```typescript
static async isHealthy(): Promise<boolean> {
  const client = SupabaseService.getInstance();
  if (!client) {
    return false;
  }
  try {
    await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const result = await client.from('jobs').select('job_id').limit(1);
        return result;
      },
      'health_check'
    );
    return true;
  } catch {
    return false; // Silent failure
  }
}
```

**After**:
```typescript
static async isHealthy(): Promise<boolean> {
  // Check environment variables
  if (!supabaseUrl || !supabaseKey) {
    console.warn('Supabase health check failed: Missing environment variables', {
      hasUrl: !!supabaseUrl,
      hasKey: !!supabaseKey,
    });
    return false;
  }

  // Wait for connection
  const client = await SupabaseService.getInstanceAsync();
  if (!client) {
    console.warn('Supabase health check failed: Client not available');
    return false;
  }

  try {
    const result = await SupabaseService.executeWithCircuitBreaker(
      async () => {
        const { data, error } = await client.from('jobs').select('job_id').limit(1);
        
        // Check for query errors
        if (error) {
          console.error('Supabase health check query error:', {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          });
          throw new Error(`Health check failed: ${error.message} (${error.code})`);
        }
        
        return { data, error: null };
      },
      'health_check'
    );
    return true;
  } catch (error: any) {
    console.error('Supabase health check failed:', {
      error: error.message,
      code: error.code,
    });
    return false;
  }
}
```

### 2. Added Async Instance Getter
**File**: `src/services/supabase.ts`

**New Method**:
```typescript
static async getInstanceAsync(): Promise<SupabaseClient | null> {
  // Waits for connection to be established
  // Returns null if connection fails
}
```

This ensures the health check waits for the Supabase connection to be fully established before checking health.

### 3. Improved Queue Health Check
**File**: `src/services/queue.ts`

**Changes**:
- Added error logging in queue health check
- Added warning messages when health check fails

**Before**:
```typescript
async isHealthy(): Promise<boolean> {
  return await SupabaseService.isHealthy();
}
```

**After**:
```typescript
async isHealthy(): Promise<boolean> {
  try {
    const isHealthy = await SupabaseService.isHealthy();
    if (!isHealthy) {
      console.warn('Queue service health check failed: Supabase is not healthy');
    }
    return isHealthy;
  } catch (error: any) {
    console.error('Queue service health check error:', {
      error: error.message,
    });
    return false;
  }
}
```

## Benefits

1. **Better Debugging**: Error messages now include:
   - Error codes (e.g., `PGRST116`, `401`)
   - Error messages
   - Error details and hints
   - Environment variable status

2. **Proper Connection Handling**: Health check now waits for connection to be established

3. **Clear Error Messages**: Logs will show exactly why health checks are failing:
   - Missing environment variables
   - Connection failures
   - Query errors (401, RLS issues, etc.)

## Next Steps

1. **Deploy the fix** to Cloud Run
2. **Check logs** to see detailed error messages if health checks still fail
3. **Verify environment variables** are set correctly:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`

## Common Issues to Check

### If health check still fails:

1. **Missing Environment Variables**
   - Check Cloud Run secrets/environment variables
   - Verify `SUPABASE_SERVICE_ROLE_KEY` is set (not `SUPABASE_ANON_KEY`)

2. **Wrong Service Role Key**
   - Get the correct key from: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/settings/api
   - Make sure it's the `service_role` key (secret), not the `anon` key

3. **RLS Policy Issues**
   - Service role key should bypass RLS automatically
   - If still getting 401 errors, check RLS policies on `jobs` table

4. **Connection Issues**
   - Check network connectivity to Supabase
   - Verify `SUPABASE_URL` is correct

## Testing

After deploying, check logs:
```bash
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=meowacc" \
  --limit 50 \
  --format json | grep -i "health\|supabase\|401"
```

Look for:
- "Supabase health check failed" messages
- Error codes and details
- Environment variable warnings

## Files Modified

- `src/services/supabase.ts` - Health check improvements
- `src/services/queue.ts` - Queue health check improvements

