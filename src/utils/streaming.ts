/**
 * Streaming Response Utilities
 * 
 * Provides utilities for streaming large responses to reduce memory usage
 * and improve transfer speed for large payloads (e.g., base64 images).
 */

import { Response } from 'express';

/**
 * Stream a large JSON response in chunks
 * Useful for responses with large base64 images
 */
export function streamJsonResponse(res: Response, data: any, chunkSize: number = 8192): void {
  // Set headers for streaming
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Transfer-Encoding', 'chunked');
  
  // Stringify the data
  const jsonString = JSON.stringify(data);
  const totalLength = jsonString.length;
  
  // Stream in chunks
  let offset = 0;
  
  const writeChunk = () => {
    if (offset >= totalLength) {
      res.end();
      return;
    }
    
    const chunk = jsonString.slice(offset, offset + chunkSize);
    offset += chunkSize;
    
    if (res.writable && !res.destroyed) {
      res.write(chunk);
      // Use setImmediate to avoid blocking the event loop
      setImmediate(writeChunk);
    } else {
      res.end();
    }
  };
  
  writeChunk();
}

/**
 * Stream a large JSON response efficiently
 * For large responses with base64 images, streams the response in chunks
 * to reduce memory usage and improve transfer speed
 */
export function streamJobResponse(res: Response, job: any): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Transfer-Encoding', 'chunked');
  
  // Stringify the entire job object
  const jsonString = JSON.stringify(job);
  const totalLength = jsonString.length;
  const chunkSize = 8192; // 8KB chunks
  
  let offset = 0;
  
  const writeChunk = () => {
    if (offset >= totalLength) {
      res.end();
      return;
    }
    
    const chunk = jsonString.slice(offset, offset + chunkSize);
    offset += chunkSize;
    
    if (res.writable && !res.destroyed) {
      res.write(chunk);
      // Use setImmediate to avoid blocking the event loop
      setImmediate(writeChunk);
    } else {
      res.end();
    }
  };
  
  writeChunk();
}

/**
 * Check if response should be streamed based on size
 */
export function shouldStream(data: any, threshold: number = 100000): boolean {
  const jsonString = JSON.stringify(data);
  return jsonString.length > threshold;
}

