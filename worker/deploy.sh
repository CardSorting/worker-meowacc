#!/bin/bash
# Deployment script for meowacc-worker Cloud Run service
# This script builds and deploys the worker service to Cloud Run

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check required environment variables
REQUIRED_VARS=(
  "GCP_PROJECT_ID"
  "CLOUDAMQP_URL"
  "REDIS_URL"
  "GEMINI_API_KEY"
)

MISSING_VARS=()
for VAR in "${REQUIRED_VARS[@]}"; do
  if [ -z "${!VAR}" ]; then
    MISSING_VARS+=("$VAR")
  fi
done

if [ ${#MISSING_VARS[@]} -ne 0 ]; then
  echo -e "${RED}Error: Missing required environment variables:${NC}"
  printf '%s\n' "${MISSING_VARS[@]}"
  echo ""
  echo "Example usage:"
  echo "  export GCP_PROJECT_ID=your-project-id"
  echo "  export CLOUDAMQP_URL=amqps://user:pass@host/vhost"
  echo "  export REDIS_URL=redis://host:port"
  echo "  export GEMINI_API_KEY=your-api-key"
  echo "  ./worker/deploy.sh"
  exit 1
fi

echo -e "${GREEN}Deploying meowacc-worker to Cloud Run...${NC}"
echo ""

# Set GCP project
echo -e "${YELLOW}Setting GCP project to ${GCP_PROJECT_ID}...${NC}"
gcloud config set project "$GCP_PROJECT_ID"

# Build and push image
echo -e "${YELLOW}Building and pushing Docker image...${NC}"
gcloud builds submit \
  --tag "gcr.io/${GCP_PROJECT_ID}/meowacc-worker:latest" \
  --tag "gcr.io/${GCP_PROJECT_ID}/meowacc-worker:$(git rev-parse --short HEAD)" \
  --config worker/cloudbuild.yaml \
  --substitutions SHORT_SHA=$(git rev-parse --short HEAD),BRANCH_NAME=$(git branch --show-current)

# Deploy to Cloud Run
echo -e "${YELLOW}Deploying to Cloud Run...${NC}"
gcloud run deploy meowacc-worker \
  --image "gcr.io/${GCP_PROJECT_ID}/meowacc-worker:latest" \
  --platform managed \
  --region us-central1 \
  --no-allow-unauthenticated \
  --memory 2Gi \
  --cpu 2 \
  --timeout 900s \
  --max-instances 10 \
  --min-instances 1 \
  --concurrency 1 \
  --port 8080 \
  --health-check-path /health \
  --set-env-vars "CLOUDAMQP_URL=${CLOUDAMQP_URL}" \
  --set-env-vars "REDIS_URL=${REDIS_URL}" \
  --set-env-vars "GEMINI_API_KEY=${GEMINI_API_KEY}" \
  --set-env-vars "NODE_ENV=production"

echo ""
echo -e "${GREEN}✅ Worker service deployed successfully!${NC}"
echo ""
echo "Service URL:"
gcloud run services describe meowacc-worker \
  --platform managed \
  --region us-central1 \
  --format 'value(status.url)'

echo ""
echo "To view logs:"
echo "  gcloud run services logs read meowacc-worker --region us-central1 --limit 50"

