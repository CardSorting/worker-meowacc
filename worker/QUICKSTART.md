# Quick Start Guide

Get the worker service up and running quickly.

## Prerequisites

- Google Cloud Project with billing enabled
- RabbitMQ instance (CloudAMQP recommended)
- Redis instance (Redis Cloud or Memorystore recommended)
- Gemini API key

## 1. Set Environment Variables

```bash
export GCP_PROJECT_ID=your-project-id
export CLOUDAMQP_URL=amqps://user:pass@host/vhost
export REDIS_URL=redis://host:port
export GEMINI_API_KEY=your-api-key
```

## 2. Deploy

```bash
./worker/deploy.sh
```

That's it! The worker will:
- Build and push the Docker image
- Deploy to Cloud Run
- Start processing jobs from RabbitMQ queues

## 3. Verify Deployment

Check health:
```bash
WORKER_URL=$(gcloud run services describe meowacc-worker \
  --platform managed \
  --region us-central1 \
  --format 'value(status.url)')

curl $WORKER_URL/health
curl $WORKER_URL/ready
```

View logs:
```bash
gcloud run services logs read meowacc-worker --region us-central1 --limit 20
```

## 4. Test Job Processing

Submit a job from the main API service, then check the worker logs to see it being processed.

## Troubleshooting

**Worker not processing jobs?**
- Check RabbitMQ connection: `curl $WORKER_URL/ready`
- Check logs: `gcloud run services logs read meowacc-worker`
- Verify queues exist in RabbitMQ management UI

**Jobs stuck?**
- Check distributed locks in Redis
- Verify worker instances are running: `gcloud run services describe meowacc-worker`
- Check for errors in logs

**High error rate?**
- Verify Gemini API key is valid
- Check rate limits
- Increase memory/CPU if needed

For more details, see [README.md](./README.md) and [WORKFLOW.md](./WORKFLOW.md).

