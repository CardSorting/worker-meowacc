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

  // Parse request body once at the start (for error handling)
  let requestBody: { jobId: string; payload: AnalyzeJobPayload } | null = null;
  let jobId: string | null = null;
  
  try {
    requestBody = await req.json() as { jobId: string; payload: AnalyzeJobPayload };
    jobId = requestBody.jobId;
  } catch (parseError) {
    return new Response(
      JSON.stringify({ error: 'Invalid request body' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }

  // Get Supabase client
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const { payload } = requestBody;

    console.log(`Processing analyze job: ${jobId}`);
    const startTime = Date.now();

    // Update job status to processing (optimized: single update)
    const { error: updateError } = await supabase
      .from('jobs')
      .update({ status: 'processing', started_at: new Date().toISOString() })
      .eq('job_id', jobId);
    
    if (updateError) {
      console.error(`Failed to update job status to processing: ${updateError.message}`);
      // Continue anyway - job might already be processing
    }

    // Get Gemini API key
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiApiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    // Call Gemini API for analysis with proper image handling and timeout
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiApiKey}`;
    
    // Use inline_data for image (same as generate function)
    // Add timeout to prevent hanging (60 seconds for analysis)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);
    
    let geminiResponse: Response;
    try {
      geminiResponse = await fetch(geminiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              {
                text: 'Analyze this image and provide a detailed description suitable for image transformation. Focus on the content, layout, text, and visual elements.'
              },
              {
                inline_data: {
                  mime_type: 'image/jpeg',
                  data: payload.image
                }
              }
            ]
          }]
        }),
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);

      if (!geminiResponse.ok) {
        const errorText = await geminiResponse.text();
        const error = new Error(`Gemini API error: ${errorText}`);
        (error as any).status = geminiResponse.status;
        throw error;
      }
    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      if (fetchError.name === 'AbortError') {
        const timeoutError = new Error('Gemini API call timed out after 60 seconds');
        (timeoutError as any).status = 504;
        throw timeoutError;
      }
      throw fetchError;
    }

    const geminiData = await geminiResponse.json();
    const analysis = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || 'Analysis completed';
    const apiCallDuration = Date.now() - startTime;
    const completedAt = new Date().toISOString();

    // Batch update: Update job status and mark queue job as completed in parallel
    const [updateResult, completeResult] = await Promise.allSettled([
      supabase
        .from('jobs')
        .update({
          status: 'completed',
          completed_at: completedAt,
          result: { analysis },
          api_call_duration: apiCallDuration,
          total_duration: apiCallDuration,
        })
        .eq('job_id', jobId),
      supabase.rpc('complete_job', {
        p_job_id: jobId,
        p_result: { analysis },
      })
    ]);

    // Log any errors but don't fail the request
    if (updateResult.status === 'rejected') {
      console.error(`Failed to update job status: ${updateResult.reason}`);
    }
    if (completeResult.status === 'rejected') {
      console.error(`Failed to complete queue job: ${completeResult.reason}`);
    }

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

    // Mark job as failed if we have jobId
    if (jobId) {
      try {
        // Reuse supabase client (already created above)
        const errorMessage = error.message || String(error);
        const shouldRetry = error.status === 429 || error.status === 503; // Retry on rate limits
        const completedAt = new Date().toISOString();

        // Batch update: Mark as failed in both jobs table and queue
        await Promise.allSettled([
          supabase.rpc('fail_job', {
            p_job_id: jobId,
            p_error_message: errorMessage,
            p_should_retry: shouldRetry,
          }),
          supabase
            .from('jobs')
            .update({
              status: 'failed',
              completed_at: completedAt,
              error: errorMessage,
            })
            .eq('job_id', jobId)
        ]);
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

