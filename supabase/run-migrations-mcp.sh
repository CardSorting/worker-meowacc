#!/bin/bash
# Run Supabase migrations using MCP (Model Context Protocol)
# 
# This script provides instructions for using MCP tools to apply migrations.
# For actual execution, use an AI assistant with MCP Supabase access.

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Supabase Migration Tool (MCP)${NC}"
echo ""

# Get project ID from environment
PROJECT_ID="${SUPABASE_PROJECT_ID:-ncfeqbpzbfvpnngpargs}"

echo -e "${YELLOW}Project ID: ${PROJECT_ID}${NC}"
echo ""

# Migration files in order
MIGRATIONS=(
    "supabase/migrations/001_create_tables.sql"
    "supabase/migrations/002_create_rpc_functions.sql"
    "supabase/migrations/003_create_cleanup_schedule.sql"
)

echo -e "${YELLOW}Migration files to apply:${NC}"
for migration in "${MIGRATIONS[@]}"; do
    if [ -f "$migration" ]; then
        echo -e "  ${GREEN}✓${NC} $migration"
    else
        echo -e "  ${RED}✗${NC} $migration (not found)"
        exit 1
    fi
done

echo ""
echo -e "${BLUE}📝 To apply these migrations using MCP:${NC}"
echo ""
echo "1. Use an AI assistant with MCP Supabase access"
echo "2. Ask: 'Apply Supabase migrations for project ${PROJECT_ID}'"
echo "3. The AI will use mcp_supabase_apply_migration for each file"
echo ""
echo -e "${YELLOW}Alternative methods:${NC}"
echo ""
echo "Option A: Supabase Dashboard"
echo "  - Go to SQL Editor"
echo "  - Copy/paste each migration file"
echo "  - Run in order"
echo ""
echo "Option B: Supabase CLI"
echo "  supabase db push"
echo ""
echo "Option C: psql (see run-migrations.sh)"
echo "  ./supabase/run-migrations.sh"
echo ""
echo -e "${GREEN}✅ Migration files validated${NC}"
echo ""
echo "See MCP_MIGRATION_GUIDE.md for detailed instructions"

