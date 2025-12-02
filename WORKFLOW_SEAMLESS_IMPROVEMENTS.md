# Seamless Workflow Improvements - Gemini API through Redis/RabbitMQ

## Overview

This document describes the improvements made to create a seamless execution flow from Gemini API through the Redis/RabbitMQ background process. These enhancements focus on better error handling, progress tracking, timeout management, and improved observability.

## Key Improvements

### 1. Progress Tracking for Long-Running Operations ✅

**Problem:** No visibility into job progress during long-running Gemini API calls, making it hard to understand what's happening.

**Solution:** Added comprehensive progress tracking:
- `JobProgress` interface with stages: `queued`, `preparing`, `calling_api`, `processing_response`, `finalizing`
- Progress percentage (0-100)
- Human-readable progress messages
- Estimated time remaining (optional)
- Automatic progress updates during API calls

**Benefits:**
- Real-time visibility into job progress
- Better user experience with progress indicators
- Easier debugging of stuck jobs
- More accurate wait time estimates

**Usage:**
```typescript
// Update progress during processing
await jobStatus.updateProgress(jobId, {
  stage: 'calling_api',
  progress: 30,
  message: 'Calling Gemini API...',
});

// Progress is automatically included in job status responses
const job = await jobStatus.get(jobId);
console.log(job.progress); // { stage: 'calling_api', progress: 30, ... }
```

### 2. Enhanced Gemini API Client ✅

**Problem:** Basic error handling, no retry logic, no timeout management, difficult to track API call progress.

**Solution:** Created `GeminiClient` class with:
- Automatic retry with exponential backoff
- Rate limit detection and handling
- Configurable timeouts
- Progress callbacks
- Better error messages with error codes
- API call duration tracking

**Features:**
- **Retry Logic**: Configurable max retries (default: 3) with exponential backoff
- **Rate Limiting**: Automatic detection and handling of rate limits with retry-after support
- **Timeout Management**: Configurable timeouts per operation (default: 2 minutes)
- **Progress Tracking**: Callbacks for progress updates during API calls
- **Error Classification**: Retryable vs non-retryable errors
- **Duration Tracking**: Records API call duration for performance monitoring

**Configuration:**
```typescript
const client = new GeminiClient({
  apiKey: process.env.GEMINI_API_KEY,
  imageModel: 'gemini-2.5-flash-image',
  analysisModel: 'gemini-3-pro-preview',
  maxRetries: 3,
  retryDelay: 1000,
  timeout: 120000, // 2 minutes
  rateLimitRetryDelay: 5000,
});
```

**Usage:**
```typescript
// Analyze image with progress tracking
const analysis = await geminiClient.analyzeImage(
  imageBase64,
  prompt,
  {
    onProgress: (progress) => {
      console.log(`Stage: ${progress.stage}, Message: ${progress.message}`);
    },
    timeout: 180000, // 3 minutes for this call
  }
);

// Generate image with progress tracking
const image = await geminiClient.generateImage(
  imageBase64,
  prompt,
  {
    onProgress: (progress) => {
      updateUI(progress);
    },
  }
);
```

### 3. Enhanced Error Handling ✅

**Problem:** Generic error messages, no distinction between retryable and non-retryable errors, poor rate limit handling.

**Solution:** Enhanced error handling with:
- `GeminiError` interface with error codes and retryable flags
- Rate limit information extraction (retry-after, limit, remaining)
- Error classification (retryable vs non-retryable)
- Better error messages with context

**Error Types:**
- `RATE_LIMIT_EXCEEDED`: Rate limit errors with retry-after information
- `ETIMEDOUT`: Timeout errors
- `HTTP_4xx`: Client errors (non-retryable)
- `HTTP_5xx`: Server errors (retryable)
- Network errors: Connection issues (retryable)

**Usage:**
```typescript
try {
  const result = await geminiClient.analyzeImage(image, prompt);
} catch (error: GeminiError) {
  if (error.code === 'RATE_LIMIT_EXCEEDED') {
    const retryAfter = error.rateLimit?.retryAfter || 5000;
    console.log(`Rate limited, retry after ${retryAfter}ms`);
  } else if (error.retryable) {
    // Retry logic handled automatically
  } else {
    // Non-retryable error, handle accordingly
  }
}
```

### 4. Improved Worker Error Recovery ✅

**Problem:** Workers didn't track retry counts, no compensation for partial failures, poor error context.

**Solution:** Enhanced worker error recovery:
- Job-level retry count tracking
- Progress updates on errors
- Better error context in logs
- Distinction between message retries and job retries

**Features:**
- `incrementRetryCount()`: Track retries at job level
- Progress updates on errors
- Enhanced error logging with context
- Separate tracking of message retries vs job retries

**Usage:**
```typescript
catch (error: any) {
  // Update progress to show error
  await jobStatus.updateProgress(jobId, {
    stage: 'finalizing',
    progress: 0,
    message: `Error: ${error.message}`,
  });

  // Increment retry count
  const retryCount = await jobStatus.incrementRetryCount(jobId);

  // Determine if should retry based on both message and job retry counts
  if (shouldRetry(error, messageRetryCount, retryCount)) {
    throw error; // Will trigger RabbitMQ retry
  }
}
```

### 5. API Call Duration Tracking ✅

**Problem:** No visibility into how long Gemini API calls take, making it hard to optimize timeouts and identify slow operations.

**Solution:** Added duration tracking:
- `recordApiCallDuration()`: Records API call duration
- Stored in `JobInfo.apiCallDuration`
- Used for performance monitoring and timeout optimization

**Benefits:**
- Better timeout configuration
- Performance monitoring
- Identify slow operations
- Optimize retry delays

**Usage:**
```typescript
const startTime = Date.now();
const result = await geminiClient.analyzeImage(image, prompt);
const duration = Date.now() - startTime;
await jobStatus.recordApiCallDuration(jobId, duration);
```

### 6. Enhanced Job Status Fields ✅

**Problem:** Missing fields for complete job tracking and observability.

**Solution:** Added new fields to `JobInfo`:
- `progress`: Progress tracking information
- `retryCount`: Number of retry attempts
- `apiCallDuration`: Duration of API call in milliseconds
- `totalDuration`: Total job duration in milliseconds

**Benefits:**
- Complete job lifecycle tracking
- Better observability
- Performance insights
- Easier debugging

## Workflow Improvements

### Before
1. Job created → status: `pending`
2. Worker picks up job → status: `processing`
3. Call Gemini API (no progress updates)
4. On success → status: `completed`
5. On error → status: `failed` (no retry context)

### After
1. Job created → status: `pending`, progress: `queued`
2. Worker picks up job → status: `processing`, progress: `preparing`
3. Call Gemini API with progress callbacks:
   - `calling_api` (30%)
   - `processing_response` (70%)
   - `finalizing` (90%)
4. On success → status: `completed`, progress: `finalizing` (100%)
5. On error → status: `failed`, progress: `finalizing` (0%), retry count incremented
6. Retry logic considers both message and job retry counts

## Performance Improvements

### Metrics

- **Progress Updates**: Real-time visibility (no polling needed)
- **Error Recovery**: Automatic retry with exponential backoff
- **Timeout Management**: Configurable per operation
- **API Call Tracking**: Duration metrics for optimization

### Before vs After

**Before:**
- No progress visibility
- Generic error handling
- Fixed timeouts
- No retry tracking
- Basic error messages

**After:**
- Real-time progress updates
- Enhanced error handling with classification
- Configurable timeouts
- Comprehensive retry tracking
- Detailed error messages with context

## Configuration

### Environment Variables

```bash
# Gemini API Configuration
GEMINI_API_KEY=your_api_key
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image
GEMINI_ANALYSIS_MODEL=gemini-3-pro-preview

# Retry Configuration
GEMINI_MAX_RETRIES=3
GEMINI_RETRY_DELAY=1000
GEMINI_TIMEOUT=120000
GEMINI_RATE_LIMIT_RETRY_DELAY=5000
```

### Worker Configuration

```typescript
// Create Gemini client
const geminiClient = createGeminiClient();

// Use in worker
await rabbitMQ.consume('ai.analyze', async (message, rawMessage) => {
  await jobStatus.processWithLock(message.jobId, async (job) => {
    const result = await geminiClient.analyzeImage(
      message.payload.image,
      message.payload.prompt,
      {
        onProgress: async (progress) => {
          await jobStatus.updateProgress(message.jobId, {
            stage: progress.stage as any,
            progress: calculateProgress(progress.stage),
            message: progress.message,
          });
        },
      }
    );
    await jobStatus.setStatus(message.jobId, 'completed', result);
  });
});
```

## API Response Enhancements

### Job Status Response

```json
{
  "jobId": "abc123",
  "status": "processing",
  "progress": {
    "stage": "calling_api",
    "progress": 30,
    "message": "Calling Gemini API (attempt 1/4)",
    "lastUpdated": "2024-01-01T12:00:00Z"
  },
  "retryCount": 0,
  "apiCallDuration": null,
  "totalDuration": null,
  "createdAt": "2024-01-01T11:59:00Z",
  "startedAt": "2024-01-01T11:59:30Z"
}
```

## Monitoring & Alerts

### Key Metrics

1. **Progress Updates**
   - Track progress update frequency
   - Alert if progress stalls for >5 minutes

2. **API Call Duration**
   - Track P50, P95, P99 durations
   - Alert if duration exceeds thresholds

3. **Retry Rates**
   - Track retry count distribution
   - Alert if >20% of jobs require retries

4. **Error Rates**
   - Track error types and frequencies
   - Alert on rate limit errors

### Recommended Alerts

- **High Priority:**
  - Progress stalls for >5 minutes
  - API call duration >3 minutes (P95)
  - Rate limit errors >10% of requests

- **Medium Priority:**
  - Retry rate >20%
  - API call duration >2 minutes (P95)
  - Progress update failures

## Migration Guide

### For Existing Workers

1. **Update imports:**
```typescript
import { createGeminiClient } from '../src/services/geminiClient.js';
```

2. **Create Gemini client:**
```typescript
const geminiClient = createGeminiClient();
```

3. **Update job processing:**
```typescript
// Before
const result = await callGeminiAPI(image, prompt);

// After
const result = await geminiClient.analyzeImage(image, prompt, {
  onProgress: async (progress) => {
    await jobStatus.updateProgress(jobId, {
      stage: progress.stage as any,
      progress: calculateProgress(progress.stage),
      message: progress.message,
    });
  },
});
```

4. **Add progress updates:**
```typescript
await jobStatus.updateProgress(jobId, {
  stage: 'preparing',
  progress: 10,
  message: 'Preparing image...',
});
```

### For New Workers

Use the enhanced worker example in `examples/worker-example.ts` which includes:
- Progress tracking
- Error handling
- Retry logic
- Duration tracking

## Testing Recommendations

### 1. Progress Tracking
- Verify progress updates during API calls
- Test progress updates on errors
- Verify progress is included in job status

### 2. Error Handling
- Test rate limit handling
- Test timeout handling
- Test retry logic
- Verify error classification

### 3. Duration Tracking
- Verify API call duration is recorded
- Test with slow API responses
- Verify duration is included in job status

### 4. Retry Logic
- Test retry on rate limits
- Test retry on timeouts
- Test retry on network errors
- Verify retry count tracking

## Future Enhancements

1. **Streaming Support**
   - Real-time progress updates from streaming API
   - Partial result updates
   - Better user experience

2. **Adaptive Timeouts**
   - Adjust timeouts based on historical durations
   - Per-model timeout configuration

3. **Advanced Progress Tracking**
   - Estimated time remaining calculation
   - Progress prediction based on historical data

4. **Enhanced Metrics**
   - Export metrics to Prometheus/StatsD
   - Dashboard for progress tracking
   - Alerting on progress stalls

## References

- [Gemini API Documentation](https://ai.google.dev/docs)
- [Error Handling Best Practices](https://cloud.google.com/apis/design/errors)
- [Retry Patterns](https://cloud.google.com/architecture/exponential-backoff)

