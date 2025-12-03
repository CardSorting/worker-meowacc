#!/bin/bash

# Improved redeployment script for Cloud Run with validation, health checks, and rollback support
# This script provides a safer deployment experience with pre-flight checks

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Improved Cloud Run Redeployment${NC}"
echo ""

# Check if required environment variables are set
if [ -z "$GCP_PROJECT_ID" ]; then
    GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
    if [ -z "$GCP_PROJECT_ID" ]; then
        echo -e "${RED}❌ Error: GCP_PROJECT_ID environment variable is not set${NC}"
        echo -e "${YELLOW}   Set it with: export GCP_PROJECT_ID=your-project-id${NC}"
        exit 1
    else
        echo -e "${BLUE}ℹ️  Using GCP project from gcloud config: $GCP_PROJECT_ID${NC}"
    fi
fi

# Set defaults
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}

echo -e "${BLUE}Configuration:${NC}"
echo -e "  Project: $GCP_PROJECT_ID"
echo -e "  Service: $SERVICE_NAME"
echo -e "  Region: $REGION"
echo ""

# Check if service exists
SERVICE_EXISTS=false
if gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" &>/dev/null; then
    SERVICE_EXISTS=true
    echo -e "${GREEN}✅ Service exists${NC}"
    
    # Get current revision and image
    CURRENT_IMAGE=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" --format='value(spec.template.spec.containers[0].image)' 2>/dev/null || echo "")
    if [ -n "$CURRENT_IMAGE" ]; then
        echo -e "${BLUE}  Current image: $CURRENT_IMAGE${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  Service does not exist, will create new service${NC}"
fi
echo ""

# Function to check secret
check_secret() {
    local secret_name=$1
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Validate required secrets or environment variables
echo -e "${BLUE}🔍 Validating configuration...${NC}"

REQUIRED_SECRETS_OK=true
if ! check_secret "supabase-url"; then
    if [ -z "$SUPABASE_URL" ]; then
        echo -e "${RED}  ❌ Missing: SUPABASE_URL (secret or environment variable)${NC}"
        REQUIRED_SECRETS_OK=false
    else
        echo -e "${YELLOW}  ○ SUPABASE_URL (using environment variable)${NC}"
    fi
else
    echo -e "${GREEN}  ✓ supabase-url secret exists${NC}"
fi

if ! check_secret "supabase-service-role-key"; then
    if [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
        echo -e "${RED}  ❌ Missing: SUPABASE_SERVICE_ROLE_KEY (secret or environment variable)${NC}"
        REQUIRED_SECRETS_OK=false
    else
        echo -e "${YELLOW}  ○ SUPABASE_SERVICE_ROLE_KEY (using environment variable)${NC}"
    fi
else
    echo -e "${GREEN}  ✓ supabase-service-role-key secret exists${NC}"
fi

if [ "$REQUIRED_SECRETS_OK" = false ]; then
    echo ""
    echo -e "${RED}❌ Required configuration missing!${NC}"
    echo -e "${YELLOW}   Set up secrets using: ${GREEN}./setup-secrets-unified.sh${NC}"
    echo -e "${YELLOW}   Or set environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY${NC}"
    exit 1
fi

echo ""

# Check optional secrets
OPTIONAL_SECRETS=("supabase-storage-bucket" "REDACTED_SECRET" "redis-url" "cloudamqp-url" "allowed-origins")
echo -e "${BLUE}Optional configuration:${NC}"
for secret in "${OPTIONAL_SECRETS[@]}"; do
    if check_secret "$secret"; then
        echo -e "${GREEN}  ✓ $secret${NC}"
    else
        echo -e "${YELLOW}  ○ $secret (not set)${NC}"
    fi
done
echo ""

# Ask for confirmation
if [ "$SERVICE_EXISTS" = true ]; then
    echo -e "${YELLOW}⚠️  This will create a new revision and route traffic to it.${NC}"
    echo -e "${YELLOW}   The previous revision will remain available for rollback.${NC}"
    echo ""
    read -p "Continue with deployment? (y/N) " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Deployment cancelled${NC}"
        exit 0
    fi
fi

# Get current revision for rollback (if service exists)
PREVIOUS_REVISION=""
if [ "$SERVICE_EXISTS" = true ]; then
    PREVIOUS_REVISION=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" --format='value(status.latestReadyRevisionName)' 2>/dev/null || echo "")
    if [ -n "$PREVIOUS_REVISION" ]; then
        echo -e "${BLUE}📌 Previous revision (for rollback): $PREVIOUS_REVISION${NC}"
    fi
fi

echo ""
echo -e "${GREEN}📦 Building Docker image...${NC}"

# Build with commit SHA if in git repo
COMMIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "latest")
BUILD_TAG="gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:$COMMIT_SHA"
LATEST_TAG="gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest"

if [ "$COMMIT_SHA" != "latest" ]; then
    echo -e "${BLUE}  Commit: $COMMIT_SHA${NC}"
    gcloud builds submit --tag "$BUILD_TAG" --tag "$LATEST_TAG"
    DEPLOY_IMAGE="$BUILD_TAG"
else
    echo -e "${YELLOW}  Not in a git repository, using 'latest' tag${NC}"
    gcloud builds submit --tag "$LATEST_TAG"
    DEPLOY_IMAGE="$LATEST_TAG"
fi

echo ""
echo -e "${GREEN}🚀 Deploying to Cloud Run...${NC}"

# Use deploy.sh logic but with improved output
USE_SECRETS=false
SECRETS_ARRAY=()

if check_secret "supabase-url" && check_secret "supabase-service-role-key"; then
    USE_SECRETS=true
    SECRETS_ARRAY+=("SUPABASE_URL=supabase-url:latest")
    SECRETS_ARRAY+=("SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest")
    
    if check_secret "supabase-storage-bucket"; then
        SECRETS_ARRAY+=("SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest")
    fi
    if check_secret "REDACTED_SECRET"; then
        SECRETS_ARRAY+=("GEMINI_API_KEY=REDACTED_SECRET:latest")
    fi
    if check_secret "redis-url"; then
        SECRETS_ARRAY+=("REDIS_URL=redis-url:latest")
    fi
    if check_secret "cloudamqp-url"; then
        SECRETS_ARRAY+=("CLOUDAMQP_URL=cloudamqp-url:latest")
    fi
    if check_secret "allowed-origins"; then
        SECRETS_ARRAY+=("ALLOWED_ORIGINS=allowed-origins:latest")
    fi
fi

# Check for conflicting environment variables if migrating to secrets
ENV_VARS_TO_CLEAR=()
if [ "$USE_SECRETS" = true ] && [ "$SERVICE_EXISTS" = true ]; then
    echo -e "${BLUE}🔍 Checking for conflicting environment variables...${NC}"
    
    # Get current env vars from service (semicolon or newline separated)
    CURRENT_ENV_VARS_RAW=$(gcloud run services describe "$SERVICE_NAME" \
        --region="$REGION" \
        --project="$GCP_PROJECT_ID" \
        --format='value(spec.template.spec.containers[0].env[].name)' 2>/dev/null || echo "")
    
    # Convert semicolon-separated to newline-separated for easier parsing
    CURRENT_ENV_VARS=$(echo "$CURRENT_ENV_VARS_RAW" | tr ';' '\n' | grep -v "^$")
    
    # Variables that might conflict when migrating to secrets
    CONFLICTING_VARS=("SUPABASE_URL" "SUPABASE_SERVICE_ROLE_KEY" "SUPABASE_STORAGE_BUCKET" \
        "GEMINI_API_KEY" "REDIS_URL" "CLOUDAMQP_URL" "ALLOWED_ORIGINS")
    
    for var in "${CONFLICTING_VARS[@]}"; do
        # Check if this variable exists as env var and we want to set it as secret
        if echo "$CURRENT_ENV_VARS" | grep -q "^${var}$"; then
            # Check if we're setting this as a secret
            for secret_entry in "${SECRETS_ARRAY[@]}"; do
                if [[ "$secret_entry" == "${var}="* ]]; then
                    ENV_VARS_TO_CLEAR+=("$var")
                    echo -e "${YELLOW}  ⚠ Found env var '$var' that conflicts with secret - will remove${NC}"
                    break
                fi
            done
        fi
    done
    
    # Note: We'll remove conflicting env vars in the same deploy command below
    # This avoids creating a broken revision
    if [ ${#ENV_VARS_TO_CLEAR[@]} -gt 0 ]; then
        CLEAR_VARS_STRING=$(IFS=,; echo "${ENV_VARS_TO_CLEAR[*]}")
        echo -e "${YELLOW}  ⚠ Will remove env vars and set as secrets in single deployment: ${ENV_VARS_TO_CLEAR[*]}${NC}"
    else
        echo -e "${GREEN}  ✓ No conflicting environment variables found${NC}"
    fi
fi

# Build deployment command
DEPLOY_CMD="gcloud run deploy $SERVICE_NAME \
  --image $DEPLOY_IMAGE \
  --platform managed \
  --region $REGION \
  --allow-unauthenticated \
  --memory ${MEMORY:-512Mi} \
  --cpu ${CPU:-1} \
  --timeout ${TIMEOUT:-60s} \
  --max-instances ${MAX_INSTANCES:-10} \
  --min-instances ${MIN_INSTANCES:-0} \
  --concurrency ${CONCURRENCY:-80} \
  --port 8080"

# Remove conflicting env vars in the same deploy command (before adding secrets)
if [ ${#ENV_VARS_TO_CLEAR[@]} -gt 0 ]; then
    CLEAR_VARS_STRING=$(IFS=,; echo "${ENV_VARS_TO_CLEAR[*]}")
    DEPLOY_CMD="$DEPLOY_CMD --remove-env-vars=$CLEAR_VARS_STRING"
fi

# Add secrets
if [ "$USE_SECRETS" = true ] && [ ${#SECRETS_ARRAY[@]} -gt 0 ]; then
    SECRETS_STRING=$(IFS=,; echo "${SECRETS_ARRAY[*]}")
    DEPLOY_CMD="$DEPLOY_CMD --update-secrets=$SECRETS_STRING"
fi

# Add environment variables (non-sensitive or fallback)
ENV_VARS_ARRAY=()
if [ "$USE_SECRETS" = false ]; then
    [ ! -z "$SUPABASE_URL" ] && ENV_VARS_ARRAY+=("SUPABASE_URL=$SUPABASE_URL")
    [ ! -z "$SUPABASE_SERVICE_ROLE_KEY" ] && ENV_VARS_ARRAY+=("SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY")
    [ ! -z "$SUPABASE_STORAGE_BUCKET" ] && ENV_VARS_ARRAY+=("SUPABASE_STORAGE_BUCKET=$SUPABASE_STORAGE_BUCKET")
    [ ! -z "$GEMINI_API_KEY" ] && ENV_VARS_ARRAY+=("GEMINI_API_KEY=$GEMINI_API_KEY")
    [ ! -z "$REDIS_URL" ] && ENV_VARS_ARRAY+=("REDIS_URL=$REDIS_URL")
    [ ! -z "$CLOUDAMQP_URL" ] && ENV_VARS_ARRAY+=("CLOUDAMQP_URL=$CLOUDAMQP_URL")
    [ ! -z "$ALLOWED_ORIGINS" ] && ENV_VARS_ARRAY+=("ALLOWED_ORIGINS=$ALLOWED_ORIGINS")
fi

if [ ${#ENV_VARS_ARRAY[@]} -gt 0 ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars=$(IFS=,; echo "${ENV_VARS_ARRAY[*]}")"
fi

# Execute deployment
if eval $DEPLOY_CMD; then
    echo ""
    echo -e "${GREEN}✅ Deployment successful!${NC}"
else
    echo ""
    echo -e "${RED}❌ Deployment failed!${NC}"
    if [ -n "$PREVIOUS_REVISION" ] && [ "$SERVICE_EXISTS" = true ]; then
        echo -e "${YELLOW}   To rollback, run:${NC}"
        echo -e "${BLUE}   gcloud run services update-traffic $SERVICE_NAME --to-revisions=$PREVIOUS_REVISION=100 --region=$REGION${NC}"
    fi
    exit 1
fi

# Get service URL
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" --format='value(status.url)')
echo ""
echo -e "${GREEN}🌐 Service URL:${NC}"
echo "$SERVICE_URL"

# Health check
echo ""
echo -e "${BLUE}🏥 Running health checks...${NC}"
sleep 5  # Wait for service to be ready

HEALTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$SERVICE_URL/health" 2>/dev/null || echo "000")
READY_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$SERVICE_URL/ready" 2>/dev/null || echo "000")

if [ "$HEALTH_STATUS" = "200" ]; then
    echo -e "${GREEN}  ✓ Health check passed (HTTP $HEALTH_STATUS)${NC}"
else
    echo -e "${YELLOW}  ⚠ Health check returned HTTP $HEALTH_STATUS${NC}"
fi

if [ "$READY_STATUS" = "200" ]; then
    echo -e "${GREEN}  ✓ Readiness check passed (HTTP $READY_STATUS)${NC}"
else
    echo -e "${YELLOW}  ⚠ Readiness check returned HTTP $READY_STATUS${NC}"
fi

echo ""
echo -e "${GREEN}✅ Redeployment complete!${NC}"
echo ""
echo -e "${BLUE}📋 Useful commands:${NC}"
echo -e "  View logs: ${BLUE}gcloud run services logs read $SERVICE_NAME --region=$REGION${NC}"
echo -e "  View service: ${BLUE}gcloud run services describe $SERVICE_NAME --region=$REGION${NC}"
if [ -n "$PREVIOUS_REVISION" ]; then
    echo -e "  Rollback: ${BLUE}gcloud run services update-traffic $SERVICE_NAME --to-revisions=$PREVIOUS_REVISION=100 --region=$REGION${NC}"
fi

