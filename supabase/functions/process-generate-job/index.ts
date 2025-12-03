// @ts-nocheck - Deno edge function, not Node.js TypeScript
/**
 * Supabase Edge Function: Process Generate Job
 * 
 * Processes image generation jobs from the queue.
 * Triggered automatically when a job is inserted into job_queue.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GenerateJobPayload {
  image: string;
  customPrompt?: string;
  logContent?: string;
  variant?: string;
  intensity?: number;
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
    const { jobId, payload } = await req.json() as { jobId: string; payload: GenerateJobPayload };

    console.log(`Processing generate job: ${jobId}`);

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

    // Build prompt - always infographic mode
    // Defaults: nekomimi variant, educational intensity (1)
    const variant = (payload.variant || 'nekomimi') as 'kawaii' | 'nekomimi' | 'y2k-sparkle';
    const intensity = payload.intensity ?? 1;
    
    // Build infographic prompt with proper defaults
    const variantName = variant === 'nekomimi' ? 'Nekomimi' : variant === 'kawaii' ? 'Kawaii' : 'Y2K Sparkle';
    const levelNote = intensity === 1
      ? '\n\n📚 LEVEL 1: Transform into a CHILDREN\'S SCHOOLROOM EDUCATIONAL POSTER - Pastel colors, chibi characters, kawaii vibes. Make corporate data easy to understand for average people with friendly, approachable visuals!\n\n🎓 CLASSROOM POSTER FORMAT REQUIRED: Must include Learning Objectives, Vocabulary Section, Main Content with Visual Aids, Examples, and Summary/Review sections - exactly like educational posters found in elementary school classrooms!'
      : '';
    
    const modeHeader = `═══════════════════════════════════════════════════════════════
🎯 CRITICAL: YOU MUST CREATE AN INFOGRAPHIC TRANSFORMATION 🎯
MODE: INFOGRAPHIC (NOT manga panel, NOT meme, NOT standard image)
VARIANT: ${variantName.toUpperCase()}
${intensity === 1 ? 'LEVEL 1: CHILDREN\'S EDUCATIONAL POSTER STYLE' : ''}
${intensity === 2 ? 'LEVEL 2: EXTREME CHAOTIC CORPORATE × GYARU CAT GIRL' : ''}
═══════════════════════════════════════════════════════════════

⚠️ IMPORTANT: This is INFOGRAPHIC MODE. You MUST:
• Create a professional infographic layout with structured information
• Use infographic design elements (charts, graphs, sections, visual hierarchy)
• Apply infographic styling (not manga panels, not memes, not regular images)
• Follow ALL infographic instructions below - they override any conflicting instructions

═══════════════════════════════════════════════════════════════\n\n`;

    const basePrompt = `Transform this image into a professional, world-class ${variantName} anime cat girl infographic with Y2K aesthetic optimized for maximum engagement and visual appeal.${levelNote}

Create a structured infographic layout with:
• Clear visual hierarchy and sections
• Charts, graphs, and data visualizations where appropriate
• Engaging ${variantName.toLowerCase()} anime cat girl characters
• Y2K aesthetic elements (sparkles, gradients, retro-futuristic design)
• Professional infographic design principles

Output must be a complete infographic, not a manga panel or meme.`;

    const prompt = payload.customPrompt 
      ? `${modeHeader}${payload.customPrompt.trim()}\n\n${basePrompt}`
      : `${modeHeader}${basePrompt}`;

    // Call Gemini API for image generation
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${geminiApiKey}`;
    
    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: payload.image } }
          ]
        }]
      }),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      throw new Error(`Gemini API error: ${errorText}`);
    }

    const geminiData = await geminiResponse.json();
    const generatedImage = geminiData.candidates?.[0]?.content?.parts?.[0]?.inline_data?.data;

    if (!generatedImage) {
      throw new Error('No image generated by Gemini API');
    }

    // Update job status to completed
    await supabase
      .from('jobs')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        result: { image: generatedImage },
      })
      .eq('job_id', jobId);

    // Mark queue job as completed
    await supabase.rpc('complete_job', {
      p_job_id: jobId,
      p_result: { image: generatedImage },
    });

    console.log(`Completed generate job: ${jobId}`);

    return new Response(
      JSON.stringify({ success: true, jobId, result: { image: generatedImage } }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error('Error processing generate job:', error);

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
          p_should_retry: error.status === 429 || error.status === 503, // Retry on rate limits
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

