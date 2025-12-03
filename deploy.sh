#!/bin/bash

# Deployment script for Meowacc Cloud Run service
# Uses Cloud Run secrets for Supabase credentials (recommended) or falls back to environment variables

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Deploying Meowacc Service to Cloud Run${NC}"

# Check if required environment variables are set
if [ -z "$GCP_PROJECT_ID" ]; then
    echo -e "${RED}❌ Error: GCP_PROJECT_ID environment variable is not set${NC}"
    echo -e "${YELLOW}   Set it with: export GCP_PROJECT_ID=your-project-id${NC}"
    echo -e "${YELLOW}   Or run: gcloud config set project YOUR_PROJECT_ID${NC}"
    exit 1
fi

# Set defaults
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}
MEMORY=${MEMORY:-512Mi}
CPU=${CPU:-1}
TIMEOUT=${TIMEOUT:-60s}
MAX_INSTANCES=${MAX_INSTANCES:-10}
MIN_INSTANCES=${MIN_INSTANCES:-0}
CONCURRENCY=${CONCURRENCY:-80}

# Check if secrets exist in Secret Manager
USE_SECRETS=false
SECRETS_ARRAY=()

check_secret() {
    local secret_name=$1
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Check for required Supabase secrets
if check_secret "supabase-url" && check_secret "supabase-service-role-key"; then
    USE_SECRETS=true
    echo -e "${GREEN}✅ Found Cloud Run secrets for Supabase credentials${NC}"
    SECRETS_ARRAY+=("SUPABASE_URL=supabase-url:latest")
    SECRETS_ARRAY+=("SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest")
    
    # Check for optional Supabase secrets
    if check_secret "supabase-storage-bucket"; then
        SECRETS_ARRAY+=("SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest")
    fi
    
    # Check for optional AI/Gemini secrets
    if check_secret "REDACTED_SECRET"; then
        SECRETS_ARRAY+=("GEMINI_API_KEY=REDACTED_SECRET:latest")
    fi
    
    # Check for optional Redis secrets
    if check_secret "redis-url"; then
        SECRETS_ARRAY+=("REDIS_URL=redis-url:latest")
    fi
    
    # Check for optional RabbitMQ secrets
    if check_secret "cloudamqp-url"; then
        SECRETS_ARRAY+=("CLOUDAMQP_URL=cloudamqp-url:latest")
    fi
    
    # Check for optional CORS secrets
    if check_secret "allowed-origins"; then
        SECRETS_ARRAY+=("ALLOWED_ORIGINS=allowed-origins:latest")
    fi
else
    echo -e "${YELLOW}⚠️  Cloud Run secrets not found, checking for environment variables...${NC}"
    if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
        echo -e "${YELLOW}⚠️  Warning: Supabase credentials not set${NC}"
        echo -e "${YELLOW}   Set up secrets using: ${GREEN}./setup-secrets-unified.sh${NC}"
        echo -e "${YELLOW}   Or set environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY${NC}"
        echo ""
        echo -e "${YELLOW}   Required environment variables:${NC}"
        echo -e "     - SUPABASE_URL"
        echo -e "     - SUPABASE_SERVICE_ROLE_KEY"
        exit 1
    fi
fi

echo -e "${GREEN}📦 Building Docker image...${NC}"
gcloud builds submit --tag gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME

echo -e "${GREEN}🚀 Deploying to Cloud Run...${NC}"

# Check if service exists
SERVICE_EXISTS=false
if gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" &>/dev/null; then
    SERVICE_EXISTS=true
fi

# Check for conflicting environment variables if migrating to secrets
if [ "$USE_SECRETS" = true ] && [ "$SERVICE_EXISTS" = true ]; then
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
    
    ENV_VARS_TO_CLEAR=()
    for var in "${CONFLICTING_VARS[@]}"; do
        # Check if this variable exists as env var and we want to set it as secret
        if echo "$CURRENT_ENV_VARS" | grep -q "^${var}$"; then
            # Check if we're setting this as a secret
            for secret_entry in "${SECRETS_ARRAY[@]}"; do
                if [[ "$secret_entry" == "${var}="* ]]; then
                    ENV_VARS_TO_CLEAR+=("$var")
                    echo -e "${YELLOW}  ⚠ Found env var '$var' that conflicts with secret${NC}"
                    break
                fi
            done
        fi
    done
    
    # Remove conflicting env vars before deployment (must be done separately)
    if [ ${#ENV_VARS_TO_CLEAR[@]} -gt 0 ]; then
        CLEAR_VARS_STRING=$(IFS=,; echo "${ENV_VARS_TO_CLEAR[*]}")
        echo -e "${YELLOW}⚠️  Removing conflicting environment variables: ${ENV_VARS_TO_CLEAR[*]}${NC}"
        if gcloud run services update "$SERVICE_NAME" \
            --region="$REGION" \
            --project="$GCP_PROJECT_ID" \
            --remove-env-vars="$CLEAR_VARS_STRING" \
            --quiet 2>&1; then
            echo -e "${GREEN}  ✓ Successfully removed conflicting env vars${NC}"
            # Wait a moment for the update to propagate
            sleep 2
        else
            echo -e "${YELLOW}  ⚠ Warning: Failed to remove some env vars, continuing anyway...${NC}"
        fi
    fi
fi

# Build the gcloud run deploy command
DEPLOY_CMD="gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest \
  --platform managed \
  --region $REGION \
  --allow-unauthenticated \
  --memory $MEMORY \
  --cpu $CPU \
  --timeout $TIMEOUT \
  --max-instances $MAX_INSTANCES \
  --min-instances $MIN_INSTANCES \
  --concurrency $CONCURRENCY \
  --port 8080"

# Add secrets if using them
if [ "$USE_SECRETS" = true ] && [ ${#SECRETS_ARRAY[@]} -gt 0 ]; then
    SECRETS_STRING=$(IFS=,; echo "${SECRETS_ARRAY[*]}")
    DEPLOY_CMD="$DEPLOY_CMD --update-secrets=$SECRETS_STRING"
    echo -e "${GREEN}✅ Using Cloud Run secrets for configuration${NC}"
fi

# Build environment variables array (for non-sensitive config or fallback)
ENV_VARS_ARRAY=()

# Only add credentials as env vars if not using secrets
if [ "$USE_SECRETS" = false ]; then
    # Required Supabase
    if [ ! -z "$SUPABASE_URL" ]; then
        ENV_VARS_ARRAY+=("SUPABASE_URL=$SUPABASE_URL")
    fi
    if [ ! -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
        ENV_VARS_ARRAY+=("SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY")
    fi
    
    # Optional Supabase
    if [ ! -z "$SUPABASE_STORAGE_BUCKET" ]; then
        ENV_VARS_ARRAY+=("SUPABASE_STORAGE_BUCKET=$SUPABASE_STORAGE_BUCKET")
    fi
    
    # Optional AI/Gemini
    if [ ! -z "$GEMINI_API_KEY" ]; then
        ENV_VARS_ARRAY+=("GEMINI_API_KEY=$GEMINI_API_KEY")
    fi
    
    # Optional Redis
    if [ ! -z "$REDIS_URL" ]; then
        ENV_VARS_ARRAY+=("REDIS_URL=$REDIS_URL")
    fi
    
    # Optional RabbitMQ
    if [ ! -z "$CLOUDAMQP_URL" ]; then
        ENV_VARS_ARRAY+=("CLOUDAMQP_URL=$CLOUDAMQP_URL")
    fi
    
    # Optional CORS
    if [ ! -z "$ALLOWED_ORIGINS" ]; then
        ENV_VARS_ARRAY+=("ALLOWED_ORIGINS=$ALLOWED_ORIGINS")
    fi
fi

# Add non-sensitive config as env vars (even if using secrets for sensitive ones)
if [ "$USE_SECRETS" = true ]; then
    # Only add as env var if not in secrets
    if [ ! -z "$SUPABASE_STORAGE_BUCKET" ] && ! check_secret "supabase-storage-bucket"; then
        ENV_VARS_ARRAY+=("SUPABASE_STORAGE_BUCKET=$SUPABASE_STORAGE_BUCKET")
    fi
    if [ ! -z "$ALLOWED_ORIGINS" ] && ! check_secret "allowed-origins"; then
        ENV_VARS_ARRAY+=("ALLOWED_ORIGINS=$ALLOWED_ORIGINS")
    fi
fi

# Add other non-sensitive environment variables
if [ ! -z "$MAX_FILE_SIZE" ]; then
    ENV_VARS_ARRAY+=("MAX_FILE_SIZE=$MAX_FILE_SIZE")
fi

if [ ! -z "$RATE_LIMIT_WINDOW_MS" ]; then
    ENV_VARS_ARRAY+=("RATE_LIMIT_WINDOW_MS=$RATE_LIMIT_WINDOW_MS")
fi

if [ ! -z "$RATE_LIMIT_MAX" ]; then
    ENV_VARS_ARRAY+=("RATE_LIMIT_MAX=$RATE_LIMIT_MAX")
fi

if [ ! -z "$NODE_ENV" ]; then
    ENV_VARS_ARRAY+=("NODE_ENV=$NODE_ENV")
fi

# Add environment variables if any are set
if [ ${#ENV_VARS_ARRAY[@]} -gt 0 ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars=$(IFS=,; echo "${ENV_VARS_ARRAY[*]}")"
fi

# Execute deployment
eval $DEPLOY_CMD

echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""
echo -e "${GREEN}🌐 Service URL:${NC}"
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)')
echo $SERVICE_URL

echo ""
if [ "$USE_SECRETS" = false ]; then
    echo -e "${YELLOW}💡 Tip: For better security, set up Cloud Run secrets:${NC}"
    echo -e "  ${GREEN}./setup-secrets-unified.sh${NC}"
    echo ""
fi
echo -e "${YELLOW}📋 Next Steps:${NC}"
echo -e "To set up custom domain mapping for api.meowacc.com, run:"
echo -e "  ${GREEN}./setup-domain.sh${NC}"
echo ""
echo -e "To test the deployment:"
echo -e "  ${BLUE}curl $SERVICE_URL/health${NC}"
echo -e "  ${BLUE}curl $SERVICE_URL/ready${NC}"
