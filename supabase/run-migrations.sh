#!/bin/bash
# Run Supabase database migrations
# This script runs all migration files in order

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
    echo -e "${RED}Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set${NC}"
    echo "Set them in your environment or .env file"
    exit 1
fi

# Extract database connection details from SUPABASE_URL
# Format: https://[project-ref].supabase.co
PROJECT_REF=$(echo "$SUPABASE_URL" | sed -E 's|https://([^.]+)\.supabase\.co.*|\1|')
DB_HOST="${PROJECT_REF}.supabase.co"
DB_PORT="5432"
DB_NAME="postgres"
DB_USER="postgres"

# Get password from service role key (it's in the connection string format)
# For Supabase, we need to use the direct connection string
# You can get this from: Supabase Dashboard → Settings → Database → Connection string

echo -e "${YELLOW}Running Supabase migrations...${NC}"
echo "Project: $PROJECT_REF"
echo ""

# Migration files in order
MIGRATIONS=(
    "supabase/migrations/001_create_tables.sql"
    "supabase/migrations/002_create_rpc_functions.sql"
    "supabase/migrations/003_create_cleanup_schedule.sql"
)

# Check if psql is available
if ! command -v psql &> /dev/null; then
    echo -e "${RED}Error: psql is not installed${NC}"
    echo "Install PostgreSQL client tools or use Supabase Dashboard SQL Editor"
    exit 1
fi

# Check if connection string is provided
if [ -z "$DATABASE_URL" ]; then
    echo -e "${YELLOW}Warning: DATABASE_URL not set${NC}"
    echo "You can set it as: postgresql://postgres:[PASSWORD]@${DB_HOST}:${DB_PORT}/${DB_NAME}"
    echo ""
    echo "Alternatively, you can:"
    echo "1. Use Supabase Dashboard SQL Editor (recommended)"
    echo "2. Use Supabase CLI: supabase db push"
    echo ""
    read -p "Enter database password (or press Enter to skip): " DB_PASSWORD
    
    if [ -z "$DB_PASSWORD" ]; then
        echo -e "${YELLOW}Skipping migration execution${NC}"
        echo "Please run migrations manually using one of the methods above"
        exit 0
    fi
    
    DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}"
fi

# Run each migration
for migration in "${MIGRATIONS[@]}"; do
    if [ ! -f "$migration" ]; then
        echo -e "${RED}Error: Migration file not found: $migration${NC}"
        exit 1
    fi
    
    echo -e "${YELLOW}Running: $migration${NC}"
    
    if psql "$DATABASE_URL" -f "$migration" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ Success: $migration${NC}"
    else
        echo -e "${RED}✗ Error: Failed to run $migration${NC}"
        echo "Check the error above and fix it before continuing"
        exit 1
    fi
done

echo ""
echo -e "${GREEN}All migrations completed successfully!${NC}"
echo ""
echo "Next steps:"
echo "1. Verify tables exist: SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';"
echo "2. Verify functions exist: SELECT routine_name FROM information_schema.routines WHERE routine_schema = 'public';"
echo "3. Set up database webhooks (see WEBHOOK_SETUP.md)"

