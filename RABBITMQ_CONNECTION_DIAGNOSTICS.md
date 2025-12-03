# RabbitMQ Connection Diagnostics Guide

## Overview

The RabbitMQ service implements automatic retry logic with a circuit breaker pattern to handle connection failures gracefully. This document explains how to diagnose and resolve connection issues.

## Circuit Breaker Behavior

### Configuration
- **Failure Threshold**: 5 consecutive failures
- **Timeout**: 60 seconds (circuit stays open for 60s before allowing retry)
- **States**: 
  - `closed`: Normal operation
  - `open`: Circuit is open, blocking connection attempts
  - `half-open`: Testing connection after timeout

### How It Works

1. **Normal Operation (Closed)**
   - Connections proceed normally
   - Failures are tracked but don't block operations

2. **Circuit Opens (After 5 Failures)**
   - Connection attempts are blocked
   - Error message: "Circuit breaker is open. Retry after Xs"
   - Automatic retry scheduled after 60 seconds

3. **Half-Open State (After Timeout)**
   - Circuit breaker allows one test connection
   - If successful → returns to `closed`
   - If failed → returns to `open` for another 60 seconds

## Connection Retry Logic

### Automatic Reconnection
- **Exponential Backoff**: 1s, 2s, 4s, 8s, ... up to 30s max
- **Max Attempts**: 10 reconnection attempts
- **Health Checks**: Every 30 seconds when connected
- **Connection Timeout**: 10 seconds per attempt

### Reconnection Flow
```
Connection Failure
  ↓
Record Failure (increment circuit breaker)
  ↓
Schedule Reconnection (exponential backoff)
  ↓
Wait for backoff delay
  ↓
Retry Connection
  ↓
Success → Reset circuit breaker
Failure → Repeat (up to 10 attempts)
```

## Diagnostic Endpoints

### 1. Metrics Endpoint
```bash
GET /metrics
```

Returns comprehensive metrics including:
- Connection status
- Circuit breaker state
- Connection attempts and failures
- Queue depths
- Time until retry (if circuit is open)

**Example Response:**
```json
{
  "rabbitmq": {
    "circuitBreaker": {
      "state": "open",
      "failures": 5,
      "timeUntilRetry": 45
    },
    "connectionStatus": {
      "isConnected": false,
      "connectionAttempts": 10,
      "failedConnections": 10,
      "lastError": "Connection timeout"
    }
  }
}
```

### 2. RabbitMQ Diagnostics Endpoint
```bash
GET /v1/diagnostics/rabbitmq
```

Returns detailed diagnostics with recommendations:
- Connection status
- Circuit breaker details
- Configuration info
- Troubleshooting recommendations

**Example Response:**
```json
{
  "status": "disconnected",
  "circuitBreaker": {
    "state": "open",
    "timeUntilRetry": 45
  },
  "recommendations": [
    "Circuit breaker is open. Wait 45 seconds before retry.",
    "Check CloudAMQP dashboard to verify instance is running.",
    "Verify network connectivity from Cloud Run to CloudAMQP."
  ]
}
```

## Common Issues and Solutions

### Issue 1: Circuit Breaker is Open

**Symptoms:**
- Error: "Circuit breaker is open. Retry after Xs"
- Connection attempts blocked
- Service logs show repeated failures

**Solutions:**
1. **Wait for Automatic Retry**
   - Circuit breaker automatically retries after 60 seconds
   - Check `/v1/diagnostics/rabbitmq` for time remaining

2. **Check CloudAMQP Instance**
   - Verify instance is running in CloudAMQP dashboard
   - Check instance status and resource usage
   - Ensure instance hasn't been paused or deleted

3. **Verify Network Connectivity**
   - Cloud Run → CloudAMQP network path
   - Check firewall rules
   - Verify CloudAMQP instance is accessible from Cloud Run region

4. **Check Configuration**
   - Verify `CLOUDAMQP_URL` environment variable is set
   - Ensure URL format is correct: `amqps://user:pass@host/vhost`
   - Verify credentials are valid

### Issue 2: Connection Timeout

**Symptoms:**
- Error: "Connection timeout"
- Connection attempts fail after 10 seconds
- No response from CloudAMQP

**Solutions:**
1. **Check CloudAMQP Instance Status**
   - Instance may be starting up
   - Wait a few minutes for instance to be fully ready
   - Check CloudAMQP dashboard for instance health

2. **Verify URL and Credentials**
   - Test connection URL manually
   - Verify username/password are correct
   - Check vhost path is correct

3. **Network Issues**
   - Cloud Run may not have network access to CloudAMQP
   - Check VPC/firewall configuration
   - Verify CloudAMQP allows connections from Cloud Run IPs

### Issue 3: Authentication Failures

**Symptoms:**
- Error: "Authentication failed" or "Access refused"
- Connection rejected immediately

**Solutions:**
1. **Verify Credentials**
   - Check username and password in `CLOUDAMQP_URL`
   - Ensure credentials haven't been rotated
   - Verify user has permissions for the vhost

2. **Check VHost**
   - Verify vhost path in URL (usually `/` or `/vhost`)
   - Ensure user has access to the specified vhost

### Issue 4: Persistent Connection Failures

**Symptoms:**
- Multiple connection attempts failing
- Circuit breaker keeps opening
- Service cannot connect after multiple retries

**Solutions:**
1. **Check Service Logs**
   ```bash
   gcloud run services logs read meowacc-uploader \
     --region=us-central1 \
     --limit=50
   ```

2. **Verify Environment Variables**
   ```bash
   gcloud run services describe meowacc-uploader \
     --region=us-central1 \
     --format="value(spec.template.spec.containers[0].env)"
   ```

3. **Test Connection Manually**
   - Use CloudAMQP management UI to test connection
   - Verify instance is accessible from your network
   - Check CloudAMQP status page for outages

4. **Review CloudAMQP Dashboard**
   - Check connection count and limits
   - Verify instance hasn't exceeded quotas
   - Check for any alerts or warnings

## Monitoring and Alerts

### Key Metrics to Monitor

1. **Connection Health**
   - `rabbitmq.connection.isConnected`
   - `rabbitmq.connection.failedConnections`
   - `rabbitmq.connection.connectionAttempts`

2. **Circuit Breaker**
   - `rabbitmq.circuitBreaker.state`
   - `rabbitmq.circuitBreaker.failures`
   - `rabbitmq.circuitBreaker.timeUntilRetry`

3. **Queue Depths**
   - `rabbitmq.queues.analyze.depth`
   - `rabbitmq.queues.generate.depth`

### Recommended Alerts

1. **Circuit Breaker Open**
   - Alert when circuit breaker state is `open` for > 2 minutes
   - Indicates persistent connection issues

2. **High Failure Rate**
   - Alert when `failedConnections / connectionAttempts > 0.5`
   - Indicates connection instability

3. **Queue Depth Growing**
   - Alert when queue depth > 100
   - May indicate worker issues or connection problems

## Manual Recovery Steps

### Step 1: Check Current Status
```bash
curl https://your-service-url/metrics | jq '.rabbitmq'
```

### Step 2: Check Diagnostics
```bash
curl https://your-service-url/v1/diagnostics/rabbitmq | jq
```

### Step 3: Verify CloudAMQP
- Log into CloudAMQP dashboard
- Check instance status
- Verify connection limits not exceeded

### Step 4: Check Service Logs
```bash
gcloud run services logs read meowacc-uploader \
  --region=us-central1 \
  --limit=100 \
  --format=json | jq '.[] | select(.textPayload | contains("RabbitMQ"))'
```

### Step 5: Force Reconnection (if needed)
If circuit breaker is stuck, you can:
1. Wait for automatic retry (60 seconds)
2. Restart the Cloud Run service
3. Verify `CLOUDAMQP_URL` is correct and update if needed

## Best Practices

1. **Monitor Circuit Breaker State**
   - Set up alerts for open circuit breaker
   - Monitor failure rates

2. **Verify Configuration on Deploy**
   - Always verify `CLOUDAMQP_URL` is set
   - Test connection after deployment

3. **Handle Graceful Degradation**
   - Service continues to operate even if RabbitMQ is down
   - Jobs will be queued when connection is restored
   - Use health checks to detect issues early

4. **Regular Health Checks**
   - Use `/ready` endpoint for Kubernetes/Cloud Run health checks
   - Monitor `/metrics` endpoint regularly
   - Set up automated monitoring

## Troubleshooting Checklist

- [ ] Check circuit breaker status via `/v1/diagnostics/rabbitmq`
- [ ] Verify `CLOUDAMQP_URL` environment variable is set
- [ ] Check CloudAMQP dashboard for instance status
- [ ] Review service logs for connection errors
- [ ] Verify network connectivity from Cloud Run to CloudAMQP
- [ ] Check if circuit breaker timeout has elapsed (60 seconds)
- [ ] Verify credentials are correct and not expired
- [ ] Check CloudAMQP connection limits and quotas
- [ ] Review recent deployments for configuration changes
- [ ] Test connection manually using CloudAMQP management UI

## Additional Resources

- [CloudAMQP Documentation](https://www.cloudamqp.com/docs/index.html)
- [RabbitMQ Best Practices](./RABBITMQ_OPTIMIZATION.md)
- [Service Metrics Documentation](./README.md#monitoring)

