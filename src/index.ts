/**
 * Cloud Run Service for uploading files to Backblaze B2
 * 
 * This service accepts multipart/form-data uploads and securely
 * handles the Backblaze B2 API interactions on the server side.
 */

import express from 'express';
import multer from 'multer';
import cors from 'cors';
import B2 from 'backblaze-b2';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 8080;

// Configure CORS - adjust origins based on your frontend domain
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true,
}));

// Parse JSON bodies
app.use(express.json());

// Configure multer for file uploads (in-memory storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// Initialize Backblaze B2 client
const b2Config: any = {
  applicationKeyId: process.env.B2_KEY_ID!,
  applicationKey: process.env.B2_APP_KEY!,
};

// Add optional endpoint configuration if provided
if (process.env.B2_ENDPOINT) {
  b2Config.apiUrl = process.env.B2_ENDPOINT;
}

const b2 = new B2(b2Config);

// B2 bucket configuration
const B2_BUCKET = process.env.B2_BUCKET || 'meowacc-archive';
const B2_BUCKET_ID = process.env.B2_BUCKET_ID!;
const B2_PUBLIC_URL = process.env.B2_PUBLIC_URL;

// Validate required environment variables
const requiredEnvVars = ['B2_KEY_ID', 'B2_APP_KEY', 'B2_BUCKET_ID'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
  console.error('❌ Missing required environment variables:', missingVars.join(', '));
  console.error('Please set these variables before starting the service.');
  process.exit(1);
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Main upload endpoint
app.post('/v1/archive', upload.single('file'), async (req, res) => {
  try {
    // Validate required fields
    if (!req.file) {
      return res.status(400).json({
        error: 'No file provided',
        message: 'Please include a file in the multipart/form-data request',
      });
    }

    const { timestamp, client_version, tags } = req.body;

    // Authenticate with B2
    await b2.authorize();

    // Get upload URL for the bucket
    const uploadUrlResponse = await b2.getUploadUrl({
      bucketId: B2_BUCKET_ID,
    });

    const uploadUrl = uploadUrlResponse.data.uploadUrl;
    const uploadAuthToken = uploadUrlResponse.data.authorizationToken;

    // Generate a unique file name
    const originalFileName = req.file.originalname || `meowacc-${Date.now()}.png`;
    const fileExtension = originalFileName.split('.').pop() || 'png';
    const uniqueFileName = `archive/${new Date().toISOString().split('T')[0]}/${uuidv4()}.${fileExtension}`;

    // Prepare file info/metadata
    const fileInfo: Record<string, string> = {
      originalName: originalFileName,
      timestamp: timestamp || new Date().toISOString(),
      clientVersion: client_version || 'unknown',
      tags: tags || 'meowacc',
      contentType: req.file.mimetype || 'image/png',
    };

    // Upload file to B2
    const uploadResponse = await b2.uploadFile({
      uploadUrl: uploadUrl,
      uploadAuthToken: uploadAuthToken,
      fileName: uniqueFileName,
      data: req.file.buffer,
      mime: req.file.mimetype || 'image/png',
      info: fileInfo,
      contentLength: req.file.size,
    });

    // Build public URL if configured
    const publicUrl = B2_PUBLIC_URL 
      ? `${B2_PUBLIC_URL.replace(/\/$/, '')}/${uniqueFileName}`
      : undefined;

    // Return success response
    const response: any = {
      success: true,
      fileId: uploadResponse.data.fileId,
      fileName: uniqueFileName,
      fileSize: uploadResponse.data.contentLength,
      contentType: uploadResponse.data.contentType,
      uploadTimestamp: new Date().toISOString(),
      metadata: {
        timestamp,
        client_version,
        tags,
      },
    };

    // Add public URL if available
    if (publicUrl) {
      response.publicUrl = publicUrl;
    }

    console.log('✨ Successfully uploaded to Backblaze B2:', response);
    res.status(200).json(response);

  } catch (error: any) {
    console.error('❌ Error uploading to Backblaze B2:', error);
    
    // Provide helpful error messages without exposing sensitive details
    const statusCode = error.response?.status || 500;
    const errorMessage = error.response?.data?.message || error.message || 'Internal server error';

    res.status(statusCode).json({
      error: 'Upload failed',
      message: errorMessage,
      timestamp: new Date().toISOString(),
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Cloud Run service listening on port ${PORT}`);
  console.log(`📦 B2 Bucket: ${B2_BUCKET}`);
  if (process.env.B2_REGION) {
    console.log(`🌍 B2 Region: ${process.env.B2_REGION}`);
  }
  if (B2_PUBLIC_URL) {
    console.log(`🔗 B2 Public URL: ${B2_PUBLIC_URL}`);
  }
});

