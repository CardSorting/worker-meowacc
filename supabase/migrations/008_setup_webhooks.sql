-- Migration: Set up database webhooks for Edge Functions
-- Created: 2024-12-03
-- Description: Creates webhook triggers to automatically invoke Edge Functions when jobs are queued

-- ============================================================================
-- Helper function to get service role key
-- Note: This should be set via Supabase dashboard or environment configuration
-- ============================================================================
CREATE OR REPLACE FUNCTION get_service_role_key()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  service_key TEXT;
BEGIN
  -- Try to get from configuration setting (set via ALTER DATABASE or ALTER ROLE)
  BEGIN
    service_key := current_setting('app.service_role_key', true);
    IF service_key IS NOT NULL AND service_key != '' THEN
      RETURN service_key;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      NULL;
  END;
  
  -- If not set, return empty string (webhooks will need to be configured manually)
  -- In production, this should be set via:
  -- ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key';
  RETURN '';
END;
$$;

COMMENT ON FUNCTION get_service_role_key() IS 'Gets the service role key from configuration. Should be set via ALTER DATABASE command.';

-- ============================================================================
-- Webhook trigger function for analyze jobs
-- ============================================================================
CREATE OR REPLACE FUNCTION trigger_webhook_analyze_job()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  service_key TEXT;
  function_url TEXT;
  payload JSONB;
  request_id BIGINT;
BEGIN
  -- Only process pending jobs for analyze queue
  IF NEW.queue_name != 'ai.analyze' OR NEW.status != 'pending' THEN
    RETURN NEW;
  END IF;
  
  -- Get service role key
  service_key := get_service_role_key();
  IF service_key = '' THEN
    -- Log warning but don't fail the transaction
    RAISE WARNING 'Service role key not configured. Webhook will not be sent. Set it via: ALTER DATABASE postgres SET app.service_role_key = ''your-key'';';
    RETURN NEW;
  END IF;
  
  -- Build Edge Function URL
  function_url := 'https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job';
  
  -- Build payload
  payload := jsonb_build_object(
    'jobId', NEW.job_id,
    'payload', NEW.payload
  );
  
  -- Send HTTP POST request asynchronously
  SELECT net.http_post(
    url := function_url,
    body := payload,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || service_key,
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 30000
  ) INTO request_id;
  
  -- Log the request (optional, for debugging)
  -- RAISE LOG 'Webhook triggered for analyze job %: request_id = %', NEW.job_id, request_id;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the transaction
    RAISE WARNING 'Failed to trigger webhook for analyze job %: %', NEW.job_id, SQLERRM;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION trigger_webhook_analyze_job() IS 'Triggers Edge Function webhook when analyze job is inserted into job_queue';

-- ============================================================================
-- Webhook trigger function for generate jobs
-- ============================================================================
CREATE OR REPLACE FUNCTION trigger_webhook_generate_job()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  service_key TEXT;
  function_url TEXT;
  payload JSONB;
  request_id BIGINT;
BEGIN
  -- Only process pending jobs for generate queue
  IF NEW.queue_name != 'ai.generate' OR NEW.status != 'pending' THEN
    RETURN NEW;
  END IF;
  
  -- Get service role key
  service_key := get_service_role_key();
  IF service_key = '' THEN
    -- Log warning but don't fail the transaction
    RAISE WARNING 'Service role key not configured. Webhook will not be sent. Set it via: ALTER DATABASE postgres SET app.service_role_key = ''your-key'';';
    RETURN NEW;
  END IF;
  
  -- Build Edge Function URL
  function_url := 'https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job';
  
  -- Build payload
  payload := jsonb_build_object(
    'jobId', NEW.job_id,
    'payload', NEW.payload
  );
  
  -- Send HTTP POST request asynchronously
  SELECT net.http_post(
    url := function_url,
    body := payload,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || service_key,
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 30000
  ) INTO request_id;
  
  -- Log the request (optional, for debugging)
  -- RAISE LOG 'Webhook triggered for generate job %: request_id = %', NEW.job_id, request_id;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the transaction
    RAISE WARNING 'Failed to trigger webhook for generate job %: %', NEW.job_id, SQLERRM;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION trigger_webhook_generate_job() IS 'Triggers Edge Function webhook when generate job is inserted into job_queue';

-- ============================================================================
-- Drop existing triggers if they exist
-- ============================================================================
DROP TRIGGER IF EXISTS webhook_analyze_job_trigger ON job_queue;
DROP TRIGGER IF EXISTS webhook_generate_job_trigger ON job_queue;

-- ============================================================================
-- Create webhook triggers
-- ============================================================================
-- Trigger for analyze jobs
CREATE TRIGGER webhook_analyze_job_trigger
  AFTER INSERT ON job_queue
  FOR EACH ROW
  WHEN (NEW.queue_name = 'ai.analyze' AND NEW.status = 'pending')
  EXECUTE FUNCTION trigger_webhook_analyze_job();

-- Trigger for generate jobs
CREATE TRIGGER webhook_generate_job_trigger
  AFTER INSERT ON job_queue
  FOR EACH ROW
  WHEN (NEW.queue_name = 'ai.generate' AND NEW.status = 'pending')
  EXECUTE FUNCTION trigger_webhook_generate_job();

-- ============================================================================
-- Comments
-- ============================================================================
COMMENT ON TRIGGER webhook_analyze_job_trigger ON job_queue IS 
  'Automatically triggers Edge Function webhook when analyze job is queued';

COMMENT ON TRIGGER webhook_generate_job_trigger ON job_queue IS 
  'Automatically triggers Edge Function webhook when generate job is queued';

