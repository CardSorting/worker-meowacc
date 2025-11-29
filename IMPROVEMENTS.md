# Cloud Run Best Practices Implementation

This document outlines the industry-standard best practices implemented in the Meowacc Backblaze Uploader service.

## ✅ Implemented Improvements

### 1. Structured Logging
- **JSON-formatted logs** with severity levels (DEBUG, INFO, WARNING, ERROR, CRITICAL)
- **Request ID tracking** for correlating logs across requests
- **Structured metadata** for better observability in Cloud Logging
- Logs are optimized for Cloud Run's logging infrastructure

### 2. Graceful Shutdown
- **SIGTERM handling** - Cloud Run sends SIGTERM before terminating containers
- **Graceful connection closing** - Stops accepting new requests while finishing in-flight requests
- **Timeout protection** - Forces shutdown after 30 seconds if graceful shutdown fails
- **Uncaught exception handling** - Prevents crashes from unhandled errors

### 3. Security Headers
- **X-Content-Type-Options: nosniff** - Prevents MIME type sniffing
- **X-Frame-Options: DENY** - Prevents clickjacking attacks
- **X-XSS-Protection** - XSS protection for older browsers
- **Strict-Transport-Security** - Enforces HTTPS connections
- **Referrer-Policy** - Controls referrer information

### 4. Health Check Endpoints
- **`/health`** - Liveness probe (indicates container is running)
- **`/ready`** - Readiness probe (indicates service is ready for traffic)
- **B2 connection validation** in readiness check
- **Shutdown state detection** - Returns 503 when shutting down

### 5. Request Tracking
- **Request ID middleware** - Generates or uses existing X-Request-ID header
- **Request ID in logs** - All logs include request ID for tracing
- **Request ID in responses** - Error responses include request ID
- **Request logging** - Logs all incoming requests with metadata

### 6. Rate Limiting
- **Configurable rate limits** via environment variables
- **Per-IP limiting** - Protects against abuse and DDoS
- **Health check exclusion** - Health endpoints bypass rate limiting
- **Standard headers** - Returns rate limit info in headers

### 7. Input Validation & Sanitization
- **File type validation** - Only allows specific MIME types
- **File size validation** - Configurable maximum file size
- **Filename sanitization** - Removes path components and dangerous characters
- **Input length limits** - Prevents buffer overflow attacks
- **Timestamp validation** - Validates ISO 8601 format

### 8. Error Handling
- **Structured error responses** - Consistent error format
- **Appropriate HTTP status codes** - 400, 401, 403, 500, 503
- **Error codes** - Machine-readable error codes
- **Request ID in errors** - For debugging and support
- **Safe error messages** - Doesn't expose sensitive information

### 9. Docker Optimization
- **Multi-stage builds** - Smaller production images
- **Non-root user** - Runs as `nodejs` user for security
- **Layer caching** - Optimized for build cache efficiency
- **Minimal dependencies** - Only production dependencies in final image
- **Health check** - Container-level health check

### 10. Cloud Build Configuration
- **Build caching** - Uses cache-from for faster builds
- **Parallel steps** - Optimized build pipeline
- **Timeouts** - Appropriate timeouts for each step
- **Resource allocation** - Uses high-CPU machine type
- **Revision annotations** - Tracks commit SHA and branch

### 11. Request Logging Middleware
- **Request/response logging** - Logs all HTTP requests
- **Duration tracking** - Measures request processing time
- **Status code logging** - Tracks response status codes
- **User agent tracking** - Logs client information

### 12. CORS Configuration
- **Configurable origins** - Environment-based CORS configuration
- **Credentials support** - Allows credentials in CORS requests
- **Cache headers** - Sets appropriate CORS cache headers
- **Security** - Validates origin against allowed list

## Configuration Options

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `8080` |
| `NODE_ENV` | Node environment | `production` |
| `MAX_FILE_SIZE` | Maximum file size in bytes | `10485760` (10MB) |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | `900000` (15 min) |
| `RATE_LIMIT_MAX` | Max requests per window | `100` |
| `ALLOWED_ORIGINS` | CORS allowed origins | `*` |

## Monitoring & Observability

### Logging
- All logs are structured JSON for Cloud Logging
- Severity levels enable log filtering
- Request IDs enable request tracing
- Timestamps in ISO 8601 format

### Health Checks
- Use `/health` for liveness probes
- Use `/ready` for readiness probes
- Configure in Cloud Run:
  ```bash
  --health-check-path=/ready
  ```

### Metrics
- Request duration logged for performance monitoring
- Error rates tracked via log severity
- File upload metrics (size, duration) logged

## Security Best Practices

1. **Non-root container** - Runs as unprivileged user
2. **Input validation** - All inputs validated and sanitized
3. **Rate limiting** - Protection against abuse
4. **Security headers** - Standard security headers
5. **Error handling** - No sensitive data in error messages
6. **CORS restrictions** - Configurable origin restrictions
7. **File type validation** - Only allowed MIME types
8. **File size limits** - Prevents resource exhaustion

## Performance Optimizations

1. **Multi-stage Docker builds** - Smaller images, faster deployments
2. **Build caching** - Faster CI/CD pipelines
3. **Efficient logging** - JSON structured logs
4. **Connection pooling** - B2 client reuses connections
5. **Memory-efficient uploads** - In-memory processing with limits

## Deployment Recommendations

### Cloud Run Configuration
```bash
--memory=512Mi
--cpu=1
--timeout=60s
--max-instances=10
--min-instances=0
--concurrency=80
--health-check-path=/ready
```

### Environment Variables
- Use Secret Manager for sensitive credentials (B2 keys)
- Set appropriate rate limits based on expected traffic
- Configure CORS origins for production
- Set file size limits based on use case

## Future Enhancements

Potential improvements for future iterations:

1. **Metrics Export** - OpenTelemetry or Prometheus metrics
2. **Distributed Tracing** - Cloud Trace integration
3. **Request Validation Schema** - JSON Schema validation
4. **API Versioning** - Better version management
5. **Authentication** - Optional API key authentication
6. **Quota Management** - Per-user upload quotas
7. **Image Processing** - Optional image optimization
8. **CDN Integration** - Direct CDN upload support

## References

- [Cloud Run Best Practices](https://cloud.google.com/run/docs/tips)
- [12-Factor App Methodology](https://12factor.net/)
- [OWASP Security Guidelines](https://owasp.org/)
- [Node.js Production Best Practices](https://github.com/goldbergyoni/nodebestpractices)

