#!/usr/bin/env node
/**
 * Apply Supabase migrations using MCP (Model Context Protocol)
 * 
 * This script can be used with an AI assistant that has MCP Supabase access.
 * It provides migration SQL content that can be applied via MCP tools.
 * 
 * Usage:
 *   SUPABASE_PROJECT_ID=ncfeqbpzbfvpnngpargs node apply-migrations-mcp.js
 */

const fs = require('fs');
const path = require('path');

// Migration files in order
const MIGRATIONS = [
  {
    name: '001_create_tables',
    file: path.join(__dirname, 'migrations', '001_create_tables.sql'),
    description: 'Create base tables (jobs, job_queue, idempotency_keys, job_metadata)',
  },
  {
    name: '002_create_rpc_functions',
    file: path.join(__dirname, 'migrations', '002_create_rpc_functions.sql'),
    description: 'Create RPC functions (dequeue_job, complete_job, fail_job, etc.)',
  },
  {
    name: '003_create_cleanup_schedule',
    file: path.join(__dirname, 'migrations', '003_create_cleanup_schedule.sql'),
    description: 'Set up automatic cleanup schedule',
  },
];

// Get project ID from environment
const PROJECT_ID = process.env.SUPABASE_PROJECT_ID || 'ncfeqbpzbfvpnngpargs';

/**
 * Read migration file content
 */
function readMigrationFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Migration file not found: ${filePath}`);
  }
  return fs.readFileSync(filePath, 'utf-8');
}

/**
 * Main function
 */
function main() {
  console.log('🚀 Supabase Migration Tool (MCP)');
  console.log(`   Project ID: ${PROJECT_ID}\n`);

  // Validate all migration files exist
  for (const migration of MIGRATIONS) {
    if (!fs.existsSync(migration.file)) {
      console.error(`❌ Error: Migration file not found: ${migration.file}`);
      process.exit(1);
    }
  }

  // Display migration information
  console.log('📋 Migration files to apply:\n');
  
  const migrationsData = [];
  
  for (const migration of MIGRATIONS) {
    try {
      const sql = readMigrationFile(migration.file);
      
      console.log(`📄 ${migration.name}`);
      console.log(`   ${migration.description}`);
      console.log(`   Size: ${sql.length} characters\n`);
      
      migrationsData.push({
        name: migration.name,
        description: migration.description,
        sql: sql,
      });
    } catch (error) {
      console.error(`   ❌ Error: ${error.message}`);
      process.exit(1);
    }
  }

  console.log('✅ All migration files loaded successfully');
  console.log('\n📝 To apply these migrations:');
  console.log('\n   1. Using MCP (with AI assistant):');
  console.log('      Ask your AI assistant to apply migrations using MCP Supabase tools');
  console.log('      Example: "Apply Supabase migrations for project ncfeqbpzbfvpnngpargs"');
  console.log('\n   2. Using Supabase Dashboard:');
  console.log('      - Go to SQL Editor');
  console.log('      - Copy/paste each migration file');
  console.log('      - Run in order');
  console.log('\n   3. Using Supabase CLI:');
  console.log('      supabase db push');
  console.log('\n   4. Using psql:');
  console.log('      ./run-migrations.sh');
  
  // Export migration data as JSON for programmatic use
  if (process.env.EXPORT_JSON) {
    console.log('\n📦 Exporting migration data as JSON...');
    const output = {
      projectId: PROJECT_ID,
      migrations: migrationsData,
    };
    fs.writeFileSync(
      path.join(__dirname, 'migrations-data.json'),
      JSON.stringify(output, null, 2)
    );
    console.log('   ✅ Exported to migrations-data.json');
  }
}

// Run if executed directly
if (require.main === module) {
  main();
}

module.exports = { MIGRATIONS, readMigrationFile, PROJECT_ID };

