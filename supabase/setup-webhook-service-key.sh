#!/bin/bash

# Script to set up service role key for database webhooks
# This script sets the service role key as a database configuration
# so that webhook triggers can authenticate with Edge Functions

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Supabase Webhook Service Role Key Setup${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Check if service role key is provided as argument
if [ -n "$1" ]; then
  SERVICE_ROLE_KEY="$1"
elif [ -n "$SUPABASE_SERVICE_ROLE_KEY" ]; then
  SERVICE_ROLE_KEY="$SUPABASE_SERVICE_ROLE_KEY"
else
  echo -e "${YELLOW}Service role key not provided.${NC}"
  echo ""
  echo "Usage:"
  echo "  $0 <service-role-key>"
  echo "  or"
  echo "  SUPABASE_SERVICE_ROLE_KEY=your-key $0"
  echo ""
  echo "To get your service role key:"
  echo "  1. Go to: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/settings/api"
  echo "  2. Copy the 'service_role' key (secret)"
  echo "  3. Run this script with the key as an argument"
  echo ""
  read -p "Enter your service role key: " SERVICE_ROLE_KEY
fi

if [ -z "$SERVICE_ROLE_KEY" ]; then
  echo -e "${RED}Error: Service role key is required${NC}"
  exit 1
fi

echo -e "${BLUE}Setting service role key in database configuration...${NC}"

# Get database connection details
if [ -z "$SUPABASE_DB_URL" ]; then
  echo -e "${YELLOW}SUPABASE_DB_URL not set. Using default connection.${NC}"
  echo -e "${YELLOW}To set it: export SUPABASE_DB_URL='postgresql://postgres:[password]@db.ncfeqbpzbfvpnngpargs.supabase.co:5432/postgres'${NC}"
  echo ""
  read -p "Enter database connection URL (or press Enter to skip): " DB_URL
  if [ -n "$DB_URL" ]; then
    SUPABASE_DB_URL="$DB_URL"
  fi
fi

if [ -z "$SUPABASE_DB_URL" ]; then
  echo -e "${RED}Error: Database connection URL is required${NC}"
  echo ""
  echo "You can set it via:"
  echo "  export SUPABASE_DB_URL='postgresql://postgres:[password]@db.ncfeqbpzbfvpnngpargs.supabase.co:5432/postgres'"
  echo ""
  echo "Or run this SQL command directly in Supabase SQL Editor:"
  echo ""
  echo "  ALTER DATABASE postgres SET app.service_role_key = '$SERVICE_ROLE_KEY';"
  echo ""
  exit 1
fi

# Set the service role key using psql
echo -e "${BLUE}Connecting to database...${NC}"
psql "$SUPABASE_DB_URL" -c "ALTER DATABASE postgres SET app.service_role_key = '$SERVICE_ROLE_KEY';" 2>&1

if [ $? -eq 0 ]; then
  echo -e "${GREEN}✓ Service role key configured successfully!${NC}"
  echo ""
  echo -e "${BLUE}Verifying configuration...${NC}"
  psql "$SUPABASE_DB_URL" -c "SELECT current_setting('app.service_role_key', true) as service_key_set;" 2>&1 | grep -q "service_key_set" && echo -e "${GREEN}✓ Configuration verified${NC}" || echo -e "${YELLOW}⚠ Could not verify configuration${NC}"
else
  echo -e "${RED}✗ Failed to set service role key${NC}"
  echo ""
  echo "You can also set it manually by running this SQL in Supabase SQL Editor:"
  echo ""
  echo "  ALTER DATABASE postgres SET app.service_role_key = '$SERVICE_ROLE_KEY';"
  echo ""
  exit 1
fi

echo ""
echo -e "${GREEN}Webhook setup complete!${NC}"
echo ""
echo "Your webhooks are now configured to automatically trigger Edge Functions when jobs are queued."
echo ""
echo "To test:"
echo "  1. Insert a test job into the job_queue table"
echo "  2. Check Edge Functions logs in Supabase dashboard"
echo "  3. Verify the job was processed"

