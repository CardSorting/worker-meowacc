#!/bin/bash

# Migration script using service YAML - completely replaces service configuration
# This bypasses Cloud Run's limitation of changing variable types

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

SERVICE_NAME="meowacc-uploader"
REGION="us-central1"
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")

if [ -z "$GCP_PROJECT_ID" ]; then
    echo -e "${RED}Error: GCP_PROJECT_ID not set${NC}"
    exit 1
fi

echo -e "${GREEN}🔄 Migrating to Secrets via Service YAML${NC}"
echo ""

# Step 1: Export current service configuration
echo -e "${BLUE}Step 1: Exporting current service configuration...${NC}"
YAML_FILE="service-config-$(date +%s).yaml"

gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format yaml > "$YAML_FILE"

echo -e "${GREEN}✓ Exported to $YAML_FILE${NC}"
echo ""

# Step 2: Create Python script to modify YAML
echo -e "${BLUE}Step 2: Creating YAML modification script...${NC}"

cat > modify-service-yaml.py << 'PYTHON_EOF'
import yaml
import sys

# Secret mappings (env var name -> secret name in Secret Manager)
SECRET_MAPPINGS = {
    'SUPABASE_URL': 'supabase-url',
    'SUPABASE_SERVICE_ROLE_KEY': 'supabase-service-role-key',
    'SUPABASE_STORAGE_BUCKET': 'supabase-storage-bucket',
    'GEMINI_API_KEY': 'REDACTED_SECRET',
    'REDIS_URL': 'redis-url',
    'CLOUDAMQP_URL': 'cloudamqp-url',
    'ALLOWED_ORIGINS': 'allowed-origins',
}

yaml_file = sys.argv[1]

with open(yaml_file, 'r') as f:
    service = yaml.safe_load(f)

# Find the container spec
container = service['spec']['template']['spec']['containers'][0]
env = container.get('env', [])

# Separate vars to keep, vars to convert to secrets, and vars to remove
new_env = []
vars_to_convert = []
vars_to_remove = []

for item in env:
    if 'name' in item:
        var_name = item['name']
        if var_name in SECRET_MAPPINGS:
            # Convert to secret
            secret_name = SECRET_MAPPINGS[var_name]
            vars_to_convert.append(var_name)
            new_env.append({
                'name': var_name,
                'valueFrom': {
                    'secretKeyRef': {
                        'name': secret_name,
                        'key': 'latest'
                    }
                }
            })
        elif var_name in ['B2_KEY_ID', 'B2_APP_KEY', 'B2_BUCKET_ID', 'B2_BUCKET', 'B2_PUBLIC_URL', 'WORKER_AUTH_TOKEN']:
            # Remove old B2/worker vars
            vars_to_remove.append(var_name)
        else:
            # Keep other env vars as-is
            new_env.append(item)

# Update the container env
container['env'] = new_env

# Write modified YAML
with open(yaml_file, 'w') as f:
    yaml.dump(service, f, default_flow_style=False, sort_keys=False)

print(f"Converted to secrets: {', '.join(vars_to_convert)}")
if vars_to_remove:
    print(f"Removed: {', '.join(vars_to_remove)}")
PYTHON_EOF

echo -e "${GREEN}✓ Created modification script${NC}"
echo ""

# Step 3: Check if Python and PyYAML are available
echo -e "${BLUE}Step 3: Checking dependencies...${NC}"
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}Error: python3 not found${NC}"
    exit 1
fi

if ! python3 -c "import yaml" 2>/dev/null; then
    echo -e "${YELLOW}Installing PyYAML...${NC}"
    pip3 install pyyaml --quiet || {
        echo -e "${RED}Error: Could not install PyYAML. Install manually: pip3 install pyyaml${NC}"
        exit 1
    }
fi

echo -e "${GREEN}✓ Dependencies ready${NC}"
echo ""

# Step 4: Modify YAML
echo -e "${BLUE}Step 4: Modifying service configuration...${NC}"
python3 modify-service-yaml.py "$YAML_FILE" || {
    echo -e "${RED}Error: Failed to modify YAML${NC}"
    exit 1
}

echo -e "${GREEN}✓ Configuration modified${NC}"
echo ""

# Step 5: Replace service
echo -e "${BLUE}Step 5: Replacing service configuration...${NC}"
echo -e "${YELLOW}This will create a new revision with secrets instead of env vars.${NC}"
echo ""

read -p "Continue? (y/N) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Migration cancelled${NC}"
    rm -f "$YAML_FILE" modify-service-yaml.py
    exit 0
fi

if gcloud run services replace "$YAML_FILE" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID"; then
    echo ""
    echo -e "${GREEN}✅ Migration complete!${NC}"
    echo ""
    echo -e "${BLUE}Verifying configuration...${NC}"
    
    # Check that secrets are being used
    SERVICE_ENV=$(gcloud run services describe "$SERVICE_NAME" \
        --region="$REGION" \
        --project="$GCP_PROJECT_ID" \
        --format='value(spec.template.spec.containers[0].env)' 2>/dev/null || echo "")
    
    if echo "$SERVICE_ENV" | grep -q "secretKeyRef"; then
        echo -e "${GREEN}✓ Secrets are configured${NC}"
    else
        echo -e "${YELLOW}⚠ Could not verify secrets configuration${NC}"
    fi
    
    # Cleanup
    rm -f "$YAML_FILE" modify-service-yaml.py
    
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo -e "  Test the service: curl \$(gcloud run services describe $SERVICE_NAME --region=$REGION --format='value(status.url)')/health"
else
    echo ""
    echo -e "${RED}❌ Migration failed!${NC}"
    echo -e "${YELLOW}The YAML file has been saved as: $YAML_FILE${NC}"
    echo -e "${YELLOW}You can review it and try manually with:${NC}"
    echo -e "  ${BLUE}gcloud run services replace $YAML_FILE --region=$REGION${NC}"
    exit 1
fi

