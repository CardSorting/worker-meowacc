#!/bin/bash

# Script to set up custom domain mapping for api.meowacc.com

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🌐 Setting up custom domain mapping for api.meowacc.com${NC}"

# Check if required environment variables are set
if [ -z "$GCP_PROJECT_ID" ]; then
    echo -e "${RED}❌ Error: GCP_PROJECT_ID environment variable is not set${NC}"
    exit 1
fi

# Set defaults
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}
DOMAIN=${DOMAIN:-api.meowacc.com}

echo -e "${GREEN}📋 Configuration:${NC}"
echo -e "  Project: $GCP_PROJECT_ID"
echo -e "  Service: $SERVICE_NAME"
echo -e "  Domain: $DOMAIN"
echo -e "  Region: $REGION"
echo ""

# Check if service exists
echo -e "${BLUE}Checking if service exists...${NC}"
if ! gcloud run services describe $SERVICE_NAME --region=$REGION --format='value(metadata.name)' &>/dev/null; then
    echo -e "${RED}❌ Error: Service '$SERVICE_NAME' not found in region '$REGION'${NC}"
    echo -e "${YELLOW}Please deploy the service first using ./deploy.sh${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Service found${NC}"
echo ""

# Check if domain mapping already exists
echo -e "${BLUE}Checking for existing domain mapping...${NC}"
if gcloud run domain-mappings describe $DOMAIN --region=$REGION --format='value(metadata.name)' &>/dev/null; then
    echo -e "${YELLOW}⚠️  Domain mapping already exists for $DOMAIN${NC}"
    read -p "Do you want to update it? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Exiting...${NC}"
        exit 0
    fi
    echo -e "${BLUE}Updating domain mapping...${NC}"
else
    echo -e "${BLUE}Creating domain mapping...${NC}"
fi

# Create or update domain mapping
gcloud run domain-mappings create \
  --service=$SERVICE_NAME \
  --domain=$DOMAIN \
  --region=$REGION \
  --platform=managed \
  2>&1 || gcloud run domain-mappings update \
  --service=$SERVICE_NAME \
  --domain=$DOMAIN \
  --region=$REGION \
  --platform=managed

echo ""
echo -e "${GREEN}✅ Domain mapping configured!${NC}"
echo ""

# Get DNS records
echo -e "${BLUE}📝 DNS Configuration Required:${NC}"
echo -e "${YELLOW}Add the following DNS records to your DNS provider:${NC}"
echo ""

gcloud run domain-mappings describe $DOMAIN --region=$REGION --format='value(status.resourceRecords)' | \
  sed 's/;/ /g' | \
  while read -r record; do
    if [ ! -z "$record" ]; then
      echo -e "${GREEN}$record${NC}"
    fi
  done

echo ""
echo -e "${BLUE}ℹ️  Detailed DNS records:${NC}"
gcloud run domain-mappings describe $DOMAIN --region=$REGION --format='table(status.resourceRecords)'

echo ""
echo -e "${YELLOW}⚠️  Next Steps:${NC}"
echo -e "1. Add the DNS records shown above to your DNS provider (where meowacc.com is registered)"
echo -e "2. Wait for DNS propagation (15 minutes to 48 hours)"
echo -e "3. Google Cloud will automatically provision an SSL certificate"
echo -e "4. Check status with: ${BLUE}gcloud run domain-mappings describe $DOMAIN --region=$REGION${NC}"
echo ""
echo -e "${GREEN}Check DNS propagation:${NC}"
echo -e "  dig $DOMAIN"
echo -e "  nslookup $DOMAIN"
echo ""

