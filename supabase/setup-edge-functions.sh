#!/bin/bash
# Interactive setup script for Supabase Edge Functions
# This script guides you through deploying and configuring edge functions

set -e

echo "═══════════════════════════════════════════════════════════════"
echo "🚀 Supabase Edge Functions Setup"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_success() { echo -e "${GREEN}✅ $1${NC}"; }
print_error() { echo -e "${RED}❌ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
print_info() { echo -e "${BLUE}ℹ️  $1${NC}"; }

# Step 1: Check Supabase CLI
echo "Step 1: Checking Supabase CLI installation..."
if ! command -v supabase &> /dev/null; then
    print_error "Supabase CLI not found!"
    echo ""
    echo "Install it with:"
    echo "  npm install -g supabase"
    echo ""
    echo "Or visit: https://supabase.com/docs/guides/cli"
    exit 1
fi
print_success "Supabase CLI is installed"

# Check CLI version
SUPABASE_VERSION=$(supabase --version 2>/dev/null || echo "unknown")
print_info "Supabase CLI version: $SUPABASE_VERSION"
echo ""

# Step 2: Check authentication
echo "Step 2: Checking Supabase authentication..."
if ! supabase projects list &> /dev/null; then
    print_warning "Not logged in to Supabase"
    echo ""
    echo "Please log in to Supabase:"
    echo "  supabase login"
    echo ""
    exit 1
fi
print_success "Authenticated with Supabase"
echo ""

# Step 3: Get project ID
echo "Step 3: Getting Supabase project ID..."

# Try to get from environment
PROJECT_ID="${SUPABASE_PROJECT_ID}"

# Try to extract from SUPABASE_URL if in .env
if [ -z "$PROJECT_ID" ] && [ -f "../.env" ]; then
    SUPABASE_URL=$(grep "^SUPABASE_URL=" ../.env | cut -d '=' -f2- | tr -d '"' | tr -d "'" | tr -d ' ' || echo "")
    if [ -n "$SUPABASE_URL" ]; then
        # Extract project ref from URL like https://xxxxx.supabase.co
        PROJECT_ID=$(echo "$SUPABASE_URL" | sed -E 's|https://([^.]+)\.supabase\.co.*|\1|')
        if [ "$PROJECT_ID" != "$SUPABASE_URL" ]; then
            print_info "Found project ID from .env: $PROJECT_ID"
        else
            PROJECT_ID=""
        fi
    fi
fi

# Try default from deploy script
if [ -z "$PROJECT_ID" ]; then
    PROJECT_ID="ncfeqbpzbfvpnngpargs"
    print_info "Using default project ID: $PROJECT_ID"
fi

# Prompt for confirmation or new project ID
echo ""
echo "Current project ID: ${BLUE}$PROJECT_ID${NC}"
echo ""
read -p "Is this correct? (y/n, or enter new project ID): " confirm

if [ "$confirm" != "y" ] && [ "$confirm" != "Y" ] && [ -n "$confirm" ]; then
    if [ "$confirm" != "n" ] && [ "$confirm" != "N" ]; then
        # User entered a new project ID
        PROJECT_ID="$confirm"
    else
        # User said no, prompt for new ID
        read -p "Enter your Supabase project ID: " PROJECT_ID
    fi
fi

if [ -z "$PROJECT_ID" ]; then
    print_error "Project ID is required"
    exit 1
fi

print_success "Using project ID: $PROJECT_ID"
echo ""

# Step 4: Verify project exists
echo "Step 4: Verifying project access..."
if supabase projects list | grep -q "$PROJECT_ID"; then
    print_success "Project found in your account"
else
    print_warning "Project not found in your projects list"
    echo "Make sure you have access to project: $PROJECT_ID"
    read -p "Continue anyway? (y/n): " continue_anyway
    if [ "$continue_anyway" != "y" ] && [ "$continue_anyway" != "Y" ]; then
        exit 1
    fi
fi
echo ""

# Step 5: Deploy Edge Functions
echo "═══════════════════════════════════════════════════════════════"
echo "Step 5: Deploying Edge Functions"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Check if functions directory exists
if [ ! -d "functions" ]; then
    print_error "Functions directory not found!"
    exit 1
fi

# Deploy each function
FUNCTIONS=("process-analyze-job" "process-generate-job" "cleanup-expired-jobs")

for func in "${FUNCTIONS[@]}"; do
    if [ ! -d "functions/$func" ]; then
        print_warning "Function $func not found, skipping..."
        continue
    fi
    
    echo "📦 Deploying $func..."
    if supabase functions deploy "$func" \
        --project-ref "$PROJECT_ID" \
        --no-verify-jwt 2>&1 | tee /tmp/supabase-deploy-$$.log; then
        print_success "$func deployed successfully"
    else
        print_error "Failed to deploy $func"
        echo "Check the logs above for details"
        read -p "Continue with other functions? (y/n): " continue_deploy
        if [ "$continue_deploy" != "y" ] && [ "$continue_deploy" != "Y" ]; then
            exit 1
        fi
    fi
    echo ""
done

# Cleanup temp file
rm -f /tmp/supabase-deploy-$$.log

echo "═══════════════════════════════════════════════════════════════"
print_success "Edge Functions deployment complete!"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Step 6: Next steps
echo "📝 Next Steps:"
echo ""
echo "1. ${BLUE}Set Environment Variables${NC}"
echo "   Go to: https://app.supabase.com/project/$PROJECT_ID/settings/functions"
echo "   Add the following secrets:"
echo ""
echo "   Required:"
echo "   • GEMINI_API_KEY - Your Gemini API key"
echo ""
echo "   Optional (usually auto-set):"
echo "   • SUPABASE_URL - Your project URL (https://$PROJECT_ID.supabase.co)"
echo "   • SUPABASE_SERVICE_ROLE_KEY - Service role key from Settings → API"
echo ""

echo "2. ${BLUE}Set Up Database Webhooks${NC}"
echo "   Go to: https://app.supabase.com/project/$PROJECT_ID/database/webhooks"
echo ""
echo "   Create webhook for ${YELLOW}process-analyze-job${NC}:"
echo "   • Name: process-analyze-jobs"
echo "   • Table: job_queue"
echo "   • Event: INSERT"
echo "   • URL: https://$PROJECT_ID.supabase.co/functions/v1/process-analyze-job"
echo "   • Method: POST"
echo "   • Headers:"
echo "     Authorization: Bearer {your_service_role_key}"
echo "     Content-Type: application/json"
echo "   • Body:"
echo "     {"
echo "       \"jobId\": \"{{job_id}}\","
echo "       \"payload\": {{payload}}"
echo "     }"
echo "   • Filter: queue_name = 'ai.analyze' AND status = 'pending'"
echo ""
echo "   Create webhook for ${YELLOW}process-generate-job${NC}:"
echo "   • Same as above, but:"
echo "   • Name: process-generate-jobs"
echo "   • URL: https://$PROJECT_ID.supabase.co/functions/v1/process-generate-job"
echo "   • Filter: queue_name = 'ai.generate' AND status = 'pending'"
echo ""
echo "   ${YELLOW}See supabase/WEBHOOK_SETUP.md for detailed instructions${NC}"
echo ""

echo "3. ${BLUE}Test the Setup${NC}"
echo "   Submit a test job via your API and verify:"
echo "   • Edge Functions are invoked (check logs in dashboard)"
echo "   • Jobs are processed successfully"
echo "   • Job status is updated correctly"
echo ""

echo "4. ${BLUE}Set Up Cleanup${NC}"
echo "   Option A: pg_cron (recommended)"
echo "   • See: supabase/migrations/003_create_cleanup_schedule.sql"
echo ""
echo "   Option B: Manual cleanup"
echo "   • Call cleanup-expired-jobs function manually"
echo ""

echo "═══════════════════════════════════════════════════════════════"
echo ""
print_info "Dashboard links:"
echo "• Project: https://app.supabase.com/project/$PROJECT_ID"
echo "• Edge Functions: https://app.supabase.com/project/$PROJECT_ID/functions"
echo "• Edge Function Logs: https://app.supabase.com/project/$PROJECT_ID/functions/logs"
echo "• Webhooks: https://app.supabase.com/project/$PROJECT_ID/database/webhooks"
echo "• Settings: https://app.supabase.com/project/$PROJECT_ID/settings/api"
echo ""
echo "For detailed documentation, see:"
echo "• supabase/EDGE_FUNCTIONS_MIGRATION.md"
echo "• supabase/WEBHOOK_SETUP.md"
echo "• supabase/README.md"
echo ""
print_success "Setup complete! 🎉"

