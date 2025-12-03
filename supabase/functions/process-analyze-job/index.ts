// @ts-nocheck - Deno edge function, not Node.js TypeScript
/**
 * Supabase Edge Function: Process Analyze Job
 * 
 * Processes image analysis jobs from the queue.
 * Triggered automatically when a job is inserted into job_queue.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface AnalyzeJobPayload {
  image: string;
}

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

    // Parse request body
    const { jobId, payload } = await req.json() as { jobId: string; payload: AnalyzeJobPayload };

    console.log(`Processing analyze job: ${jobId}`);

    // Update job status to processing
    await supabase
      .from('jobs')
      .update({ status: 'processing', started_at: new Date().toISOString() })
      .eq('job_id', jobId);

    // Get Gemini API key
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiApiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    // Call Gemini API for analysis
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiApiKey}`;
    
    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Analyze this image and provide a detailed description: ${payload.image}`
          }]
        }]
      }),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      throw new Error(`Gemini API error: ${errorText}`);
    }

    const geminiData = await geminiResponse.json();
    const analysis = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || 'Analysis completed';

    // Update job status to completed
    await supabase
      .from('jobs')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        result: { analysis },
      })
      .eq('job_id', jobId);

    // Mark queue job as completed
    await supabase.rpc('complete_job', {
      p_job_id: jobId,
      p_result: { analysis },
    });

    console.log(`Completed analyze job: ${jobId}`);

    return new Response(
      JSON.stringify({ success: true, jobId, result: { analysis } }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error('Error processing analyze job:', error);

    // Try to get jobId from request
    let jobId: string | null = null;
    try {
      const body = await req.json();
      jobId = body.jobId;
    } catch {
      // Ignore
    }

    // Mark job as failed if we have jobId
    if (jobId) {
      try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        await supabase.rpc('fail_job', {
          p_job_id: jobId,
          p_error_message: error.message || String(error),
          p_should_retry: false, // Don't retry on API errors
        });

        await supabase
          .from('jobs')
          .update({
            status: 'failed',
            completed_at: new Date().toISOString(),
            error: error.message || String(error),
          })
          .eq('job_id', jobId);
      } catch (updateError) {
        console.error('Failed to update job status:', updateError);
      }
    }

    return new Response(
      JSON.stringify({ error: error.message || String(error) }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});

