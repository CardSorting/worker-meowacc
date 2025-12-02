/**
 * Simple Worker Example - Minimal Implementation
 * 
 * This is a simplified example showing the essential code needed
 * to process jobs with distributed locking.
 */

import { rabbitMQ, JobMessage } from '../src/services/rabbitmq.js';
import { jobStatus } from '../src/services/jobStatus.js';
import * as amqp from 'amqplib';

/**
 * Simple message handler using processWithLock()
 */
async function handleMessage(
  message: JobMessage,
  _rawMessage: amqp.ConsumeMessage
): Promise<void> {
  const { jobId, type, payload } = message;

  // Process with lock - handles everything automatically
  await jobStatus.processWithLock(jobId, async (job) => {
    // Job status is automatically set to 'processing'
    
    // Your processing logic here
    console.log(`Processing ${type} job ${jobId}...`);
    
    // Example: Call your AI API, process image, etc.
    const result = await yourProcessingFunction(payload);
    
    // Update to completed
    await jobStatus.setStatus(jobId, 'completed', result);
    
    // Lock is automatically released
  });
}

/**
 * Your processing function
 */
async function yourProcessingFunction(payload: any): Promise<any> {
  // Implement your actual processing logic
  return { result: 'processed' };
}

/**
 * Start worker
 */
async function startWorker() {
  await rabbitMQ.connect();
  
  await rabbitMQ.consume('ai.analyze', handleMessage, {
    prefetch: 2,
    maxRetries: 3,
  });
  
  console.log('Worker started');
}

startWorker().catch(console.error);

