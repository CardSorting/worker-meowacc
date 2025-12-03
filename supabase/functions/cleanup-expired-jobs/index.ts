// @ts-nocheck - Deno edge function, not Node.js TypeScript
/**
 * Supabase Edge Function: Cleanup Expired Jobs
 * 
 * Cleans up expired rows from all job-related tables.
 * Can be triggered manually or via cron schedule.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('Starting cleanup of expired jobs...');

    // Call cleanup function
    const { data, error } = await supabase.rpc('cleanup_expired_rows');

    if (error) {
      throw error;
    }

    // Get counts of remaining rows for reporting
    const [jobsCount, queueCount, idempotencyCount, metadataCount] = await Promise.all([
      supabase.from('jobs').select('job_id', { count: 'exact', head: true }),
      supabase.from('job_queue').select('job_id', { count: 'exact', head: true }),
      supabase.from('idempotency_keys').select('key_hash', { count: 'exact', head: true }),
      supabase.from('job_metadata').select('job_id', { count: 'exact', head: true }),
    ]);

    const result = {
      success: true,
      timestamp: new Date().toISOString(),
      cleanup: {
        executed: true,
      },
      remainingRows: {
        jobs: jobsCount.count || 0,
        queue: queueCount.count || 0,
        idempotencyKeys: idempotencyCount.count || 0,
        metadata: metadataCount.count || 0,
      },
    };

    console.log('Cleanup completed:', result);

    return new Response(
      JSON.stringify(result),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error('Error during cleanup:', error);

    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || String(error),
        timestamp: new Date().toISOString(),
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});

