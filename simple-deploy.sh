#!/bin/bash

# Simple deployment script that preserves all existing service configuration
# This just updates the image and keeps everything else as-is

set -e

SERVICE_NAME="meowacc-uploader"
REGION="us-central1"
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "eggplays")

echo "🚀 Simple Cloud Run Deployment"
echo "Project: $GCP_PROJECT_ID"
echo "Service: $SERVICE_NAME"
echo ""

# Build image
echo "📦 Building Docker image..."
gcloud builds submit --tag gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest

echo ""
echo "🚀 Deploying to Cloud Run..."
echo "   (This will preserve all existing environment variables and configuration)"
echo ""

# Deploy - Cloud Run will preserve existing config when we just update the image
gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest \
  --region $REGION \
  --platform managed

echo ""
echo "✅ Deployment complete!"
echo ""

# Get service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME \
  --region $REGION \
  --format='value(status.url)')

echo "🌐 Service URL: $SERVICE_URL"
echo ""
echo "Testing health endpoint..."
sleep 3

if curl -sf "$SERVICE_URL/health" > /dev/null; then
    echo "✅ Service is healthy!"
else
    echo "⚠️  Health check failed - service may still be starting"
    echo "Check logs: gcloud run services logs read $SERVICE_NAME --region $REGION"
fi

