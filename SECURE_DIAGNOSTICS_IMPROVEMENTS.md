# Secure Diagnostics Improvements

## Overview
Enhanced backend diagnostics to investigate issues deeply without exposing sensitive information like the `SUPABASE_SERVICE_ROLE_KEY` in logs.

## Security Improvements

### 1. Key Masking
- **Never logs the full key value**
- Only logs:
  - Whether key is configured (boolean)
  - Key length (number)
  - Key prefix (first 8 characters - safe for Supabase keys)
- Sanitizes error messages to remove any accidentally included keys

### 2. Secure Diagnostic Information
Added `getDiagnostics()` method that provides comprehensive information without secrets:

```typescript
{
  configured: boolean,           // Whether both URL and key are set
  url: string | null,            // Supabase URL (safe to log)
  keyConfigured: boolean,        // Whether key is set (not the value)
  keyLength: number | null,      // Length of key (not the value)
  keyPrefix: string | null,      // First 8 chars (safe for Supabase)
  instanceExists: boolean,       // Whether client instance exists
  connectionState: string,       // 'connected' | 'connecting' | 'failed' | 'not_started'
  circuitBreakerState: string,   // 'closed' | 'open' | 'half-open'
  metrics: { ... }               // Connection and query metrics
}
```

### 3. Connection Testing
Added `testConnection()` method that:
- Tests URL reachability
- Tests authentication validity
- Tests table accessibility
- Returns detailed diagnostics without exposing the key
- Sanitizes error messages

### 4. Enhanced Error Logging
All error messages are sanitized to remove:
- Bearer tokens
- API keys
- Any sensitive credentials

Example:
```typescript
// Before: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
// After:  "Bearer ***"
```

## New Diagnostic Features

### 1. Startup Diagnostics
On server startup, logs comprehensive diagnostics:
```typescript
log.info('Initializing Supabase connection', {
  configured: true,
  url: 'https://ncfeqbpzbfvpnngpargs.supabase.co',
  keyConfigured: true,
  keyLength: 157,
  keyPrefix: 'eyJhbGci',  // First 8 chars only
});
```

### 2. Health Check Diagnostics
When health checks fail, logs detailed information:
```typescript
log.warning('Job queue unavailable - health check failed', {
  connectionState: 'failed',
  circuitBreakerState: 'open',
  failedConnections: 5,
  queriesFailed: 10,
  url: 'https://ncfeqbpzbfvpnngpargs.supabase.co',
  keyConfigured: true,
});
```

### 3. Connection Test Diagnostics
When connection fails, runs detailed tests:
```typescript
{
  success: false,
  diagnostics: {
    urlReachable: true,        // Can reach Supabase URL
    authenticationValid: false, // Key is invalid
    tableAccessible: false,    // Cannot access tables
    errorCode: 'PGRST301',     // Specific error code
    errorMessage: '...'        // Sanitized error message
  }
}
```

## What Gets Logged

### ✅ Safe to Log
- Supabase URL
- Whether key is configured (boolean)
- Key length (number)
- Key prefix (first 8 characters)
- Connection state
- Circuit breaker state
- Metrics (counts, latencies)
- Error codes
- Sanitized error messages

### ❌ Never Logged
- Full service role key
- Any part of the key beyond first 8 characters
- Bearer tokens in error messages
- Any credentials or secrets

## Usage

### Get Diagnostics
```typescript
import { SupabaseService } from './services/supabase.js';

const diagnostics = SupabaseService.getDiagnostics();
console.log(diagnostics);
// Outputs comprehensive info without secrets
```

### Test Connection
```typescript
const testResult = await SupabaseService.testConnection();
console.log(testResult);
// Returns detailed test results without exposing key
```

## Benefits

1. **Security**: Never exposes sensitive credentials in logs
2. **Debugging**: Provides detailed diagnostic information
3. **Troubleshooting**: Helps identify issues without needing the actual key
4. **Compliance**: Meets security best practices for logging

## Example Diagnostic Output

### Successful Connection
```json
{
  "configured": true,
  "url": "https://ncfeqbpzbfvpnngpargs.supabase.co",
  "keyConfigured": true,
  "keyLength": 157,
  "keyPrefix": "eyJhbGci",
  "instanceExists": true,
  "connectionState": "connected",
  "circuitBreakerState": "closed",
  "metrics": {
    "connectionAttempts": 1,
    "successfulConnections": 1,
    "failedConnections": 0,
    "queriesExecuted": 42,
    "queriesFailed": 0,
    "isConnected": true
  }
}
```

### Failed Connection
```json
{
  "configured": true,
  "url": "https://ncfeqbpzbfvpnngpargs.supabase.co",
  "keyConfigured": true,
  "keyLength": 157,
  "keyPrefix": "eyJhbGci",
  "instanceExists": false,
  "connectionState": "failed",
  "circuitBreakerState": "open",
  "metrics": {
    "connectionAttempts": 5,
    "successfulConnections": 0,
    "failedConnections": 5,
    "queriesExecuted": 0,
    "queriesFailed": 5,
    "isConnected": false
  }
}
```

## Files Modified

- `src/services/supabase.ts`:
  - Added `maskSensitiveValue()` helper
  - Added `getDiagnostics()` method
  - Added `testConnection()` method
  - Enhanced `isHealthy()` with detailed diagnostics
  - Sanitized all error messages

- `src/index.ts`:
  - Enhanced startup logging with diagnostics
  - Enhanced health check failure logging
  - Added diagnostic logging in analyze endpoint

## Security Checklist

- ✅ No full keys in logs
- ✅ No keys in error messages
- ✅ Bearer tokens sanitized
- ✅ Only safe metadata logged (length, prefix)
- ✅ All sensitive values masked
- ✅ Error messages sanitized

## Next Steps

1. Deploy the updated code
2. Check logs for diagnostic information
3. Use diagnostics to identify issues:
   - If `keyConfigured: false` → Key not set
   - If `keyLength` is wrong → Key might be truncated
   - If `authenticationValid: false` → Key is invalid
   - If `tableAccessible: false` → RLS or permissions issue

