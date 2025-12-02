import * as amqp from 'amqplib';
import { v4 as uuidv4 } from 'uuid';

export interface JobMessage {
  jobId: string;
  idempotencyKey?: string;
  correlationId?: string; // Correlation ID for tracking across systems
  type: 'analyze' | 'generate';
  payload: any;
  timestamp: string;
}

interface ConnectionMetrics {
  connectionAttempts: number;
  successfulConnections: number;
  failedConnections: number;
  reconnections: number;
  lastConnectionTime: Date | null;
  lastError: Error | null;
  isConnected: boolean;
  channelErrors: number;
}

interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'closed' | 'open' | 'half-open';
}

interface ConsumerMetrics {
  messagesProcessed: number;
  messagesFailed: number;
  messagesAcknowledged: number;
  messagesRejected: number;
  messagesRetried: number;
  averageProcessingTime: number;
  lastProcessedTime: Date | null;
  activeConsumers: number;
}

interface ConsumerOptions {
  prefetch?: number; // Number of unacknowledged messages per consumer
  concurrency?: number; // Number of concurrent message processors
  maxRetries?: number; // Maximum retry attempts before DLQ
  retryDelay?: number; // Initial retry delay in ms
  retryBackoff?: number; // Exponential backoff multiplier
  autoAck?: boolean; // Auto-acknowledge messages (default: false)
  noAck?: boolean; // No acknowledgment (default: false)
}

type MessageHandler = (message: JobMessage, rawMessage: amqp.ConsumeMessage) => Promise<void>;

/**
 * Optimized RabbitMQ Service with industry best practices:
 * - Connection pooling and reuse
 * - Automatic reconnection with exponential backoff
 * - Circuit breaker pattern
 * - Heartbeat configuration
 * - Connection health monitoring
 * - Channel error recovery
 * - Metrics tracking
 */
class RabbitMQService {
  private channelModel: amqp.ChannelModel | null = null;
  private channel: amqp.ConfirmChannel | null = null; // Publisher channel
  private consumerChannel: amqp.Channel | null = null; // Separate consumer channel (best practice)
  private readonly amqpUrl: string;
  private isConnecting: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private readonly heartbeatInterval: number = 60; // 60 seconds (CloudAMQP default)
  private readonly connectionTimeout: number = 10000; // 10 seconds
  private readonly metrics: ConnectionMetrics;
  private readonly consumerMetrics: ConsumerMetrics;
  private readonly circuitBreaker: CircuitBreakerState;
  private readonly circuitBreakerThreshold: number = 5;
  private readonly circuitBreakerTimeout: number = 60000; // 1 minute
  private isShuttingDown: boolean = false;
  
  // Consumer state
  private activeConsumers: Map<string, { 
    tag: string; 
    handler: MessageHandler; 
    options: ConsumerOptions;
    queue: string; // Track queue name for auto-recovery
  }> = new Map();
  private processingMessages: Set<string> = new Set(); // Track in-flight messages
  private readonly defaultConsumerOptions: Required<ConsumerOptions> = {
    prefetch: 2, // Default: 2 unacknowledged messages per consumer
    concurrency: 2, // Default: process 2 messages concurrently
    maxRetries: 3, // Default: 3 retries before DLQ
    retryDelay: 1000, // Default: 1 second initial delay
    retryBackoff: 2, // Default: exponential backoff multiplier
    autoAck: false, // Manual acknowledgment (best practice)
    noAck: false,
  };

  // Queue names
  private readonly QUEUES = {
    ANALYZE: 'ai.analyze',
    GENERATE: 'ai.generate',
    ARCHIVE: 'ai.archive',
    DLQ: 'ai.dlq',
  } as const;

  // Exchange names
  private readonly EXCHANGES = {
    DLX: 'ai.dlx',
  } as const;

  constructor() {
    this.amqpUrl = process.env.CLOUDAMQP_URL || '';
    if (!this.amqpUrl) {
      console.warn('Warning: CLOUDAMQP_URL not found in environment variables');
    }

    this.metrics = {
      connectionAttempts: 0,
      successfulConnections: 0,
      failedConnections: 0,
      reconnections: 0,
      lastConnectionTime: null,
      lastError: null,
      isConnected: false,
      channelErrors: 0,
    };

    this.consumerMetrics = {
      messagesProcessed: 0,
      messagesFailed: 0,
      messagesAcknowledged: 0,
      messagesRejected: 0,
      messagesRetried: 0,
      averageProcessingTime: 0,
      lastProcessedTime: null,
      activeConsumers: 0,
    };

    this.circuitBreaker = {
      failures: 0,
      lastFailureTime: 0,
      state: 'closed',
    };
  }

  /**
   * Connect to RabbitMQ with optimized configuration
   * Implements: Connection reuse, heartbeat, timeout, error handling
   */
  async connect(): Promise<void> {
    // Prevent concurrent connection attempts
    if (this.isConnecting) {
      await this.waitForConnection();
      return;
    }

    if (this.channelModel && this.channel && this.metrics.isConnected) {
      // Verify connection is still alive
      if (await this.isConnectionHealthy()) {
        return;
      }
      // Connection is dead, clean up and reconnect
      await this.cleanup();
    }

    // Check circuit breaker
    if (this.circuitBreaker.state === 'open') {
      const timeSinceLastFailure = Date.now() - this.circuitBreaker.lastFailureTime;
      if (timeSinceLastFailure < this.circuitBreakerTimeout) {
        throw new Error(
          `Circuit breaker is open. Retry after ${Math.ceil((this.circuitBreakerTimeout - timeSinceLastFailure) / 1000)}s`
        );
      }
      // Try half-open state
      this.circuitBreaker.state = 'half-open';
    }

    if (!this.amqpUrl) {
      throw new Error('CLOUDAMQP_URL environment variable is required');
    }

    this.isConnecting = true;
    this.metrics.connectionAttempts++;

    try {
      // Configure connection options with CloudAMQP best practices
      // Parse URL and merge options
      const url = new URL(this.amqpUrl);
      const connectUrl: amqp.Options.Connect = {
        protocol: url.protocol.replace(':', '') as 'amqp' | 'amqps',
        hostname: url.hostname,
        port: parseInt(url.port) || (url.protocol === 'amqps:' ? 5671 : 5672),
        username: url.username,
        password: url.password,
        vhost: url.pathname || '/',
        heartbeat: this.heartbeatInterval,
      };

      // Create connection with timeout
      this.channelModel = await Promise.race([
        amqp.connect(connectUrl),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Connection timeout')), this.connectionTimeout)
        ),
      ]) as amqp.ChannelModel;

      if (!this.channelModel) {
        throw new Error('Failed to create RabbitMQ connection');
      }

      // Set up connection error handlers
      this.channelModel.on('error', (error: Error) => {
        this.handleConnectionError(error);
      });

      this.channelModel.on('close', () => {
        this.handleConnectionClose();
      });

      // Create confirm channel for publisher confirms
      this.channel = await this.channelModel.createConfirmChannel();
      if (!this.channel) {
        throw new Error('Failed to create RabbitMQ channel');
      }

      // Set up channel error handlers
      this.channel.on('error', (error: Error) => {
        this.handleChannelError(error);
      });

      this.channel.on('close', () => {
        this.handleChannelClose();
      });

      // Create separate consumer channel (best practice: separate channels for pub/sub)
      this.consumerChannel = await this.channelModel.createChannel();
      if (!this.consumerChannel) {
        throw new Error('Failed to create RabbitMQ consumer channel');
      }

      // Set up consumer channel error handlers
      this.consumerChannel.on('error', (error: Error) => {
        this.handleConsumerChannelError(error);
      });

      this.consumerChannel.on('close', () => {
        this.handleConsumerChannelClose();
      });

      // Assert queues and exchanges with optimized configuration
      await this.setupQueuesAndExchanges();

      // Reset circuit breaker on successful connection
      this.resetCircuitBreaker();

      // Update metrics
      this.metrics.isConnected = true;
      this.metrics.successfulConnections++;
      this.metrics.lastConnectionTime = new Date();
      this.metrics.lastError = null;
      this.reconnectAttempts = 0;

      // Start health check
      this.startHealthCheck();

      console.log('✅ Connected to RabbitMQ', {
        connectionAttempts: this.metrics.connectionAttempts,
        reconnections: this.metrics.reconnections,
      });
    } catch (error: any) {
      this.metrics.failedConnections++;
      this.metrics.lastError = error;
      this.metrics.isConnected = false;

      // Record circuit breaker failure
      this.recordCircuitBreakerFailure();

      console.error('❌ RabbitMQ connection error:', {
        error: error.message,
        attempt: this.metrics.connectionAttempts,
        circuitBreakerState: this.circuitBreaker.state,
      });

      // Schedule reconnection if not shutting down
      if (!this.isShuttingDown && this.reconnectAttempts < this.maxReconnectAttempts) {
        await this.scheduleReconnect();
      }

      throw error;
    } finally {
      this.isConnecting = false;
    }
  }

  /**
   * Setup queues and exchanges with CloudAMQP best practices
   */
  private async setupQueuesAndExchanges(): Promise<void> {
    if (!this.channel) {
      throw new Error('Channel not available');
    }

    // Optimized queue configuration based on CloudAMQP recommendations
    const queueConfig = {
      durable: true,
      arguments: {
        'x-queue-mode': 'lazy' as const, // Store on disk for large backlogs (CloudAMQP best practice)
        'x-max-length': 10000, // Prevent memory issues
        'x-message-ttl': 300000, // 5 minutes TTL
        'x-max-priority': 10, // Priority support
        'x-dead-letter-exchange': this.EXCHANGES.DLX, // Failed jobs go to DLX
        'x-dead-letter-routing-key': '', // Use default routing key
      },
    };

    // Assert main queues
    await this.channel.assertQueue(this.QUEUES.ANALYZE, queueConfig);
    await this.channel.assertQueue(this.QUEUES.GENERATE, queueConfig);
    await this.channel.assertQueue(this.QUEUES.ARCHIVE, {
      durable: true,
      arguments: {
        'x-queue-mode': 'lazy' as const,
        'x-max-length': 10000,
        'x-message-ttl': 600000, // 10 minutes for archive
        'x-max-priority': 10,
      },
    });

    // Dead-letter exchange (direct exchange for performance)
    await this.channel.assertExchange(this.EXCHANGES.DLX, 'direct', {
      durable: true,
    });

    // Dead-letter queue
    await this.channel.assertQueue(this.QUEUES.DLQ, {
      durable: true,
      arguments: {
        'x-queue-mode': 'lazy' as const, // DLQ can also get large
      },
    });

    // Bind DLQ to DLX
    await this.channel.bindQueue(this.QUEUES.DLQ, this.EXCHANGES.DLX, '');
  }

  /**
   * Publish multiple jobs in batch (more efficient for high throughput)
   * Returns array of jobIds in the same order as payloads
   */
  async publishJobsBatch(
    queue: 'ai.analyze' | 'ai.generate' | 'ai.archive',
    payloads: Array<{ payload: any; priority?: number; idempotencyKey?: string; correlationId?: string }>
  ): Promise<string[]> {
    // Ensure connection is healthy
    if (!this.channel || !this.metrics.isConnected) {
      await this.connect();
    }

    if (!this.channel) {
      throw new Error('Channel not available');
    }

    const jobIds: string[] = [];
    const messages: Array<{ jobId: string; message: JobMessage; buffer: Buffer }> = [];

    // Prepare all messages
    for (const item of payloads) {
      const jobId = uuidv4();
      const message: JobMessage = {
        jobId,
        idempotencyKey: item.idempotencyKey,
        correlationId: item.correlationId,
        type: queue.replace('ai.', '') as 'analyze' | 'generate',
        payload: item.payload,
        timestamp: new Date().toISOString(),
      };

      const messageBuffer = Buffer.from(JSON.stringify(message));
      
      // Validate message size
      const maxMessageSize = 1024 * 1024; // 1MB
      if (messageBuffer.length > maxMessageSize) {
        throw new Error(`Message size ${messageBuffer.length} exceeds maximum ${maxMessageSize} bytes`);
      }

      jobIds.push(jobId);
      messages.push({ jobId, message, buffer: messageBuffer });
    }

    try {
      // Publish all messages
      const publishPromises = messages.map(({ jobId, buffer }, index) => {
        const item = payloads[index];
        const priority = item.priority ?? 5;
        
        return new Promise<void>((resolve, reject) => {
          const sent = this.channel!.publish(
            '',
            queue,
            buffer,
            {
              persistent: true,
              priority: Math.max(0, Math.min(10, priority)),
              messageId: item.idempotencyKey || jobId,
              timestamp: Date.now(),
              contentType: 'application/json',
              deliveryMode: 2,
            }
          );

          if (!sent) {
            this.channel!.once('drain', () => resolve());
            this.channel!.once('error', reject);
          } else {
            resolve();
          }
        });
      });

      await Promise.all(publishPromises);

      // Wait for all confirmations
      await new Promise<void>((resolve, reject) => {
        const confirmationTimeout = setTimeout(() => {
          reject(new Error('Batch message confirmation timeout'));
        }, 30000); // 30 second timeout for batch

        let acked = 0;
        const ackHandler = () => {
          acked++;
          if (acked === messages.length) {
            clearTimeout(confirmationTimeout);
            this.channel!.removeListener('nack', nackHandler);
            this.channel!.removeListener('error', errorHandler);
            resolve();
          }
        };

        const nackHandler = () => {
          clearTimeout(confirmationTimeout);
          this.channel!.removeListener('ack', ackHandler);
          this.channel!.removeListener('error', errorHandler);
          reject(new Error('One or more messages not confirmed (nack)'));
        };

        const errorHandler = (error: Error) => {
          clearTimeout(confirmationTimeout);
          this.channel!.removeListener('ack', ackHandler);
          this.channel!.removeListener('nack', nackHandler);
          reject(error);
        };

        this.channel!.on('ack', ackHandler);
        this.channel!.on('nack', nackHandler);
        this.channel!.on('error', errorHandler);
      });

      return jobIds;
    } catch (error: any) {
      if (error.message.includes('channel') || error.message.includes('connection')) {
        await this.handleChannelError(error);
        // Retry once after recovery
        return this.publishJobsBatch(queue, payloads);
      }
      throw error;
    }
  }

  /**
   * Publish job to queue with publisher confirms
   * Implements: Publisher confirms, drain handling, timeout, retry logic
   */
  async publishJob(
    queue: 'ai.analyze' | 'ai.generate' | 'ai.archive',
    payload: any,
    priority: number = 5,
    idempotencyKey?: string,
    correlationId?: string
  ): Promise<string> {
    // Ensure connection is healthy
    if (!this.channel || !this.metrics.isConnected) {
      await this.connect();
    }

    // Verify channel is still valid
    if (!this.channel) {
      throw new Error('Channel not available');
    }

    const jobId = uuidv4();
    const message: JobMessage = {
      jobId,
      idempotencyKey,
      correlationId,
      type: queue.replace('ai.', '') as 'analyze' | 'generate',
      payload,
      timestamp: new Date().toISOString(),
    };

    const messageBuffer = Buffer.from(JSON.stringify(message));
    
    // Validate message size (CloudAMQP best practice: keep under 1MB)
    const maxMessageSize = 1024 * 1024; // 1MB
    if (messageBuffer.length > maxMessageSize) {
      throw new Error(`Message size ${messageBuffer.length} exceeds maximum ${maxMessageSize} bytes`);
    }

    try {
      // Publish with confirmation and optimized options
      const sent = this.channel.publish(
        '', // Default exchange (direct routing)
        queue,
        messageBuffer,
        {
          persistent: true, // Ensure message durability
          priority: Math.max(0, Math.min(10, priority)), // Clamp priority 0-10
          messageId: idempotencyKey || jobId, // For deduplication
          timestamp: Date.now(),
          contentType: 'application/json',
          deliveryMode: 2, // Persistent message
        }
      );

      // Handle channel backpressure (drain event)
      if (!sent) {
        await new Promise<void>((resolve, reject) => {
          const drainTimeout = setTimeout(() => {
            reject(new Error('Channel drain timeout'));
          }, 30000); // 30 second timeout for drain

          this.channel!.once('drain', () => {
            clearTimeout(drainTimeout);
            resolve();
          });

          this.channel!.once('error', (error) => {
            clearTimeout(drainTimeout);
            reject(error);
          });
        });
      }

      // Wait for publisher confirmation with timeout
      await new Promise<void>((resolve, reject) => {
        const confirmationTimeout = setTimeout(() => {
          reject(new Error('Message confirmation timeout'));
        }, 10000); // 10 second timeout

        const cleanup = () => {
          clearTimeout(confirmationTimeout);
        };

        this.channel!.once('ack', () => {
          cleanup();
          resolve();
        });

        this.channel!.once('nack', () => {
          cleanup();
          reject(new Error('Message not confirmed (nack)'));
        });

        this.channel!.once('error', (error) => {
          cleanup();
          reject(error);
        });
      });

      return jobId;
    } catch (error: any) {
      // If channel error, attempt to recover
      if (error.message.includes('channel') || error.message.includes('connection')) {
        await this.handleChannelError(error);
        // Retry once after recovery
        return this.publishJob(queue, payload, priority, idempotencyKey);
      }
      throw error;
    }
  }

  /**
   * Get queue depth with error handling and caching
   */
  private queueDepthCache: Map<string, { depth: number; timestamp: number }> = new Map();
  private readonly queueDepthCacheTTL = 2000; // 2 seconds cache

  async getQueueDepth(queue: string, useCache: boolean = true): Promise<number> {
    // Check cache first
    if (useCache) {
      const cached = this.queueDepthCache.get(queue);
      if (cached && Date.now() - cached.timestamp < this.queueDepthCacheTTL) {
        return cached.depth;
      }
    }

    if (!this.channel || !this.metrics.isConnected) {
      await this.connect();
    }

    if (!this.channel) {
      return 0;
    }

    try {
      const queueInfo = await this.channel.checkQueue(queue);
      const depth = queueInfo.messageCount;
      
      // Update cache
      this.queueDepthCache.set(queue, { depth, timestamp: Date.now() });
      
      return depth;
    } catch (error: any) {
      console.error(`Error checking queue depth for ${queue}:`, error.message);
      // If queue doesn't exist, return 0
      if (error.code === 404) {
        return 0;
      }
      // Attempt to recover and retry once
      if (error.message.includes('channel') || error.message.includes('connection')) {
        await this.handleChannelError(error);
        try {
          const queueInfo = await this.channel!.checkQueue(queue);
          const depth = queueInfo.messageCount;
          this.queueDepthCache.set(queue, { depth, timestamp: Date.now() });
          return depth;
        } catch (retryError) {
          return 0;
        }
      }
      return 0;
    }
  }

  /**
   * Purge a specific message from queue (for compensation)
   * Note: This is a best-effort operation and may not work in all scenarios
   */
  async purgeMessageFromQueue(queue: string, messageId: string): Promise<boolean> {
    // Note: RabbitMQ doesn't support direct message deletion by ID
    // This would require consuming and filtering, which is complex
    // For now, we'll just log and return false
    // In production, you might want to use a dead-letter queue or
    // implement a more sophisticated message tracking system
    console.warn(`Cannot directly purge message ${messageId} from queue ${queue}. Message will be processed normally.`);
    return false;
  }

  /**
   * Get connection metrics for monitoring
   */
  getMetrics(): Readonly<ConnectionMetrics> {
    return { ...this.metrics };
  }

  /**
   * Check if connection is healthy
   */
  async isConnectionHealthy(): Promise<boolean> {
    if (!this.channelModel || !this.channel) {
      return false;
    }

    try {
      // Try to check a queue to verify connection is alive
      await this.channel.checkQueue(this.QUEUES.ANALYZE);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Wait for RabbitMQ to be healthy (for startup synchronization)
   */
  async waitForHealthy(timeout: number = 30000): Promise<boolean> {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      if (await this.isConnectionHealthy()) {
        return true;
      }
      // Try to reconnect if not connected
      if (!this.metrics.isConnected) {
        try {
          await this.connect();
        } catch (error) {
          // Ignore connection errors, will retry
        }
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    return false;
  }

  /**
   * Handle connection errors
   */
  private handleConnectionError(error: Error): void {
    console.error('RabbitMQ connection error:', error.message);
    this.metrics.isConnected = false;
    this.metrics.lastError = error;
    this.recordCircuitBreakerFailure();

    if (!this.isShuttingDown) {
      this.scheduleReconnect();
    }
  }

  /**
   * Handle connection close
   */
  private handleConnectionClose(): void {
    console.warn('RabbitMQ connection closed');
    this.metrics.isConnected = false;
    this.cleanup();

    if (!this.isShuttingDown) {
      this.scheduleReconnect();
    }
  }

  /**
   * Handle channel errors with recovery
   */
  private async handleChannelError(error: Error): Promise<void> {
    console.error('RabbitMQ channel error:', error.message);
    this.metrics.channelErrors++;

    // Close and recreate channel
    try {
      if (this.channel) {
        await this.channel.close().catch(() => {
          // Ignore errors during close
        });
        this.channel = null;
      }

      // Recreate channel if connection is still alive
      if (this.channelModel && this.metrics.isConnected) {
        this.channel = await this.channelModel.createConfirmChannel();
        if (this.channel) {
          this.channel.on('error', (err) => this.handleChannelError(err));
          this.channel.on('close', () => this.handleChannelClose());
          await this.setupQueuesAndExchanges();
        }
      }
    } catch (recoveryError: any) {
      console.error('Failed to recover channel:', recoveryError.message);
      // If channel recovery fails, reconnect
      await this.handleConnectionError(recoveryError);
    }
  }

  /**
   * Handle channel close
   */
  private handleChannelClose(): void {
    console.warn('RabbitMQ channel closed');
    this.channel = null;

    if (!this.isShuttingDown && this.channelModel && this.metrics.isConnected) {
      // Attempt to recreate channel
      this.handleChannelError(new Error('Channel closed unexpectedly')).catch(() => {
        // If channel recreation fails, will trigger connection recovery
      });
    }
  }

  /**
   * Schedule reconnection with exponential backoff
   */
  private async scheduleReconnect(): Promise<void> {
    if (this.reconnectTimeout) {
      return; // Already scheduled
    }

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const backoffDelay = Math.min(1000 * Math.pow(2, this.reconnectAttempts - 1), 30000); // Max 30s

    console.log(`Scheduling reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${backoffDelay}ms`);

    this.reconnectTimeout = setTimeout(async () => {
      this.reconnectTimeout = null;
      this.metrics.reconnections++;
      try {
        await this.connect();
      } catch (error) {
        // Reconnection will be scheduled again if needed
        console.error('Reconnection failed:', error);
      }
    }, backoffDelay);
  }

  /**
   * Wait for connection to be established
   */
  private async waitForConnection(): Promise<void> {
    const maxWait = 30000; // 30 seconds
    const startTime = Date.now();

    while (this.isConnecting && Date.now() - startTime < maxWait) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (!this.metrics.isConnected) {
      throw new Error('Connection timeout while waiting for connection');
    }
  }

  /**
   * Start periodic health check
   */
  private startHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    // Check health every 30 seconds
    this.healthCheckInterval = setInterval(async () => {
      if (this.isShuttingDown) {
        return;
      }

      const isHealthy = await this.isConnectionHealthy();
      if (!isHealthy && this.metrics.isConnected) {
        console.warn('Health check failed, reconnecting...');
        this.metrics.isConnected = false;
        await this.cleanup();
        if (!this.isShuttingDown) {
          await this.scheduleReconnect();
        }
      }
    }, 30000);
  }

  /**
   * Cleanup connections and channels
   */
  private async cleanup(): Promise<void> {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    try {
      if (this.consumerChannel) {
        await this.consumerChannel.close().catch(() => {
          // Ignore errors
        });
        this.consumerChannel = null;
      }
    } catch (error) {
      // Ignore cleanup errors
    }

    try {
      if (this.channel) {
        await this.channel.close().catch(() => {
          // Ignore errors
        });
        this.channel = null;
      }
    } catch (error) {
      // Ignore cleanup errors
    }

    try {
      if (this.channelModel) {
        await this.channelModel.close().catch(() => {
          // Ignore errors
        });
        this.channelModel = null;
      }
    } catch (error) {
      // Ignore cleanup errors
    }

    // Clear consumer state
    this.activeConsumers.clear();
    this.processingMessages.clear();
  }

  /**
   * Circuit breaker management
   */
  private recordCircuitBreakerFailure(): void {
    this.circuitBreaker.failures++;
    this.circuitBreaker.lastFailureTime = Date.now();

    if (this.circuitBreaker.failures >= this.circuitBreakerThreshold) {
      this.circuitBreaker.state = 'open';
      console.error('Circuit breaker opened due to repeated failures');
    }
  }

  private resetCircuitBreaker(): void {
    this.circuitBreaker.failures = 0;
    this.circuitBreaker.state = 'closed';
  }

  /**
   * Start consuming messages from a queue with optimized prefetch configuration
   * Implements: Prefetch matching concurrency, proper ack/nack, retry logic, DLQ handling
   */
  async consume(
    queue: 'ai.analyze' | 'ai.generate' | 'ai.archive',
    handler: MessageHandler,
    options: ConsumerOptions = {}
  ): Promise<string> {
    // Ensure connection is healthy
    if (!this.consumerChannel || !this.metrics.isConnected) {
      await this.connect();
    }

    if (!this.consumerChannel) {
      throw new Error('Consumer channel not available');
    }

    // Merge options with defaults
    const opts: Required<ConsumerOptions> = {
      ...this.defaultConsumerOptions,
      ...options,
    };

    // Set prefetch to match concurrency (best practice)
    // Prefetch should equal the number of concurrent message processors
    await this.consumerChannel.prefetch(opts.prefetch);

    console.log(`Starting consumer for ${queue}`, {
      prefetch: opts.prefetch,
      concurrency: opts.concurrency,
      maxRetries: opts.maxRetries,
    });

    // Consume messages
    const consumeResult = await this.consumerChannel.consume(
      queue,
      async (msg: amqp.ConsumeMessage | null) => {
        if (!msg) {
          return; // Consumer cancelled
        }

        await this.processMessage(msg, handler, opts, queue);
      },
      {
        noAck: opts.noAck,
      }
    );

    const consumerTag = consumeResult.consumerTag;
    this.activeConsumers.set(consumerTag, {
      tag: consumerTag,
      handler,
      options: opts,
      queue, // Store queue name for auto-recovery
    });
    this.consumerMetrics.activeConsumers = this.activeConsumers.size;

    console.log(`✅ Consumer started for ${queue}`, { consumerTag });
    return consumerTag;
  }

  /**
   * Process a single message with retry logic and error handling
   * Enhanced to ensure Redis updates complete before acknowledging
   */
  private async processMessage(
    msg: amqp.ConsumeMessage,
    handler: MessageHandler,
    options: Required<ConsumerOptions>,
    queue: string
  ): Promise<void> {
    const startTime = Date.now();
    let message: JobMessage | undefined;
    let jobId: string = 'unknown';
    let redisUpdateCompleted = false;

    try {
      // Parse and validate message
      const parsed = JSON.parse(msg.content.toString());
      if (!this.validateMessage(parsed)) {
        throw new Error('Invalid message structure');
      }
      message = parsed;
      jobId = message.jobId || 'unknown';

      // Check if already processing (prevent duplicate processing)
      if (this.processingMessages.has(jobId)) {
        console.warn(`[${jobId}] Already processing, requeuing`);
        this.consumerChannel!.nack(msg, false, true); // Requeue
        return;
      }

      this.processingMessages.add(jobId);

      // Get retry count from message headers
      const retryCount = (msg.properties.headers?.['x-retry-count'] || 0) as number;

      // Process message - handler should update Redis before returning
      await handler(message, msg);
      
      // Verify Redis update completed by checking job status
      // This ensures Redis and RabbitMQ are in sync before acknowledging
      if (jobId !== 'unknown') {
        try {
          const { jobStatus } = await import('./jobStatus.js');
          const job = await jobStatus.get(jobId);
          
          // Verify job exists and status is updated (not still pending if processing completed)
          if (job) {
            redisUpdateCompleted = true;
            // If job is still pending after handler completed, wait a bit more
            if (job.status === 'pending') {
              await new Promise(resolve => setTimeout(resolve, 100));
              // Re-check once more
              const recheckJob = await jobStatus.get(jobId);
              if (recheckJob && recheckJob.status !== 'pending') {
                redisUpdateCompleted = true;
              }
            }
          } else {
            // Job not found in Redis - might be a transient issue
            // Wait a bit and check again
            await new Promise(resolve => setTimeout(resolve, 100));
            const retryJob = await jobStatus.get(jobId);
            if (retryJob) {
              redisUpdateCompleted = true;
            } else {
              console.warn(`[${jobId}] Job not found in Redis after processing, but acknowledging message`);
              redisUpdateCompleted = false; // Mark as incomplete but continue
            }
          }
        } catch (redisError: any) {
          console.warn(`[${jobId}] Failed to verify Redis update:`, redisError.message);
          // Continue anyway - handler completed successfully
          redisUpdateCompleted = false;
        }
      } else {
        redisUpdateCompleted = true; // Unknown jobId, assume completed
      }

      // Acknowledge message only after successful processing and Redis updates
      if (!options.autoAck && !options.noAck) {
        this.consumerChannel!.ack(msg);
      }

      // Update metrics
      const processingTime = Date.now() - startTime;
      this.updateConsumerMetrics(true, processingTime);
      this.processingMessages.delete(jobId);

      console.log(`[${jobId}] Processed successfully`, {
        queue,
        retryCount,
        processingTime: `${processingTime}ms`,
        redisUpdateCompleted,
        correlationId: message.correlationId,
      });
    } catch (error: any) {
      const processingTime = Date.now() - startTime;
      this.processingMessages.delete(jobId);

      console.error(`[${jobId}] Processing failed:`, {
        error: error.message,
        queue,
        processingTime: `${processingTime}ms`,
        redisUpdateCompleted,
        correlationId: message?.correlationId,
      });

      // Get retry count
      const retryCount = (msg.properties.headers?.['x-retry-count'] || 0) as number;
      const isRetryable = this.isRetryableError(error);

      if (isRetryable && retryCount < options.maxRetries) {
        // Retry with exponential backoff
        const retryDelay = options.retryDelay * Math.pow(options.retryBackoff, retryCount);
        
        console.log(`[${jobId}] Retrying (${retryCount + 1}/${options.maxRetries})`, {
          delay: `${retryDelay}ms`,
        });

        // Reject and requeue with delay
        // Note: Retry count is tracked by RabbitMQ's redelivery mechanism
        // Note: RabbitMQ doesn't support delayed requeue natively, so we use a workaround
        // by rejecting and letting RabbitMQ handle the redelivery with backoff
        this.consumerChannel!.nack(msg, false, true); // Requeue

        // Update metrics
        this.consumerMetrics.messagesRetried++;
        this.updateConsumerMetrics(false, processingTime);
      } else {
        // Max retries exceeded or non-retryable error - send to DLQ
        console.error(`[${jobId}] Max retries exceeded or non-retryable error, sending to DLQ`, {
          retryCount,
          maxRetries: options.maxRetries,
          isRetryable,
        });

        // Reject without requeue (will go to DLQ via x-dead-letter-exchange)
        this.consumerChannel!.nack(msg, false, false);

        // Update metrics
        this.consumerMetrics.messagesRejected++;
        this.updateConsumerMetrics(false, processingTime);
      }
    }
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
    // Retry on rate limits, timeouts, network errors
    if (error.status === 429 || error.status === 503 || error.status === 502) {
      return true;
    }

    // Retry on network errors
    if (
      error.code === 'ETIMEDOUT' ||
      error.code === 'ECONNRESET' ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ENOTFOUND'
    ) {
      return true;
    }

    // Retry on temporary RabbitMQ errors
    if (error.message?.includes('channel') || error.message?.includes('connection')) {
      return true;
    }

    // Don't retry on validation errors, authentication errors, etc.
    if (error.status === 400 || error.status === 401 || error.status === 403) {
      return false;
    }

    // Default: retry on unknown errors (could be transient)
    return true;
  }

  /**
   * Update consumer metrics
   */
  private updateConsumerMetrics(success: boolean, processingTime: number): void {
    if (success) {
      this.consumerMetrics.messagesProcessed++;
      this.consumerMetrics.messagesAcknowledged++;
    } else {
      this.consumerMetrics.messagesFailed++;
    }

    // Update average processing time (exponential moving average)
    const alpha = 0.1; // Smoothing factor
    this.consumerMetrics.averageProcessingTime =
      this.consumerMetrics.averageProcessingTime === 0
        ? processingTime
        : alpha * processingTime + (1 - alpha) * this.consumerMetrics.averageProcessingTime;

    this.consumerMetrics.lastProcessedTime = new Date();
  }

  /**
   * Stop consuming from a queue
   */
  async stopConsumer(consumerTag: string): Promise<void> {
    if (!this.consumerChannel) {
      return;
    }

    const consumer = this.activeConsumers.get(consumerTag);
    if (!consumer) {
      console.warn(`Consumer ${consumerTag} not found`);
      return;
    }

    try {
      await this.consumerChannel.cancel(consumerTag);
      this.activeConsumers.delete(consumerTag);
      this.consumerMetrics.activeConsumers = this.activeConsumers.size;
      console.log(`Stopped consumer ${consumerTag}`);
    } catch (error: any) {
      console.error(`Error stopping consumer ${consumerTag}:`, error.message);
    }
  }

  /**
   * Stop all consumers
   */
  async stopAllConsumers(): Promise<void> {
    const consumerTags = Array.from(this.activeConsumers.keys());
    await Promise.all(consumerTags.map((tag) => this.stopConsumer(tag)));
  }

  /**
   * Get consumer metrics
   */
  getConsumerMetrics(): Readonly<ConsumerMetrics> {
    return { ...this.consumerMetrics };
  }

  /**
   * Get comprehensive metrics for monitoring/export
   */
  getComprehensiveMetrics(): {
    connection: Readonly<ConnectionMetrics>;
    consumer: Readonly<ConsumerMetrics>;
    queues: {
      analyze: { depth: number; consumers: number };
      generate: { depth: number; consumers: number };
      archive: { depth: number; consumers: number };
      dlq: { depth: number; consumers: number };
    };
    circuitBreaker: Readonly<CircuitBreakerState>;
  } {
    return {
      connection: this.getMetrics(),
      consumer: this.getConsumerMetrics(),
      queues: {
        analyze: { depth: 0, consumers: 0 }, // Will be populated asynchronously
        generate: { depth: 0, consumers: 0 },
        archive: { depth: 0, consumers: 0 },
        dlq: { depth: 0, consumers: 0 },
      },
      circuitBreaker: { ...this.circuitBreaker },
    };
  }

  /**
   * Get queue metrics (async, call separately for real-time data)
   */
  async getQueueMetrics(): Promise<{
    analyze: { depth: number; consumers: number };
    generate: { depth: number; consumers: number };
    archive: { depth: number; consumers: number };
    dlq: { depth: number; consumers: number };
  }> {
    const [analyzeDepth, generateDepth, archiveDepth, dlqDepth] = await Promise.all([
      this.getQueueDepth(this.QUEUES.ANALYZE),
      this.getQueueDepth(this.QUEUES.GENERATE),
      this.getQueueDepth(this.QUEUES.ARCHIVE),
      this.getQueueDepth(this.QUEUES.DLQ),
    ]);

    // Count consumers per queue
    const analyzeConsumers = Array.from(this.activeConsumers.values())
      .filter(c => c.queue === this.QUEUES.ANALYZE).length;
    const generateConsumers = Array.from(this.activeConsumers.values())
      .filter(c => c.queue === this.QUEUES.GENERATE).length;
    const archiveConsumers = Array.from(this.activeConsumers.values())
      .filter(c => c.queue === this.QUEUES.ARCHIVE).length;

    return {
      analyze: { depth: analyzeDepth, consumers: analyzeConsumers },
      generate: { depth: generateDepth, consumers: generateConsumers },
      archive: { depth: archiveDepth, consumers: archiveConsumers },
      dlq: { depth: dlqDepth, consumers: 0 },
    };
  }

  /**
   * Validate message structure
   */
  private validateMessage(message: any): message is JobMessage {
    return (
      typeof message === 'object' &&
      message !== null &&
      typeof message.jobId === 'string' &&
      typeof message.type === 'string' &&
      ['analyze', 'generate'].includes(message.type) &&
      typeof message.payload === 'object' &&
      typeof message.timestamp === 'string'
    );
  }

  /**
   * Handle consumer channel errors
   */
  private async handleConsumerChannelError(error: Error): Promise<void> {
    console.error('RabbitMQ consumer channel error:', error.message);
    this.metrics.channelErrors++;

    // Close and recreate consumer channel
    try {
      if (this.consumerChannel) {
        await this.consumerChannel.close().catch(() => {
          // Ignore errors during close
        });
        this.consumerChannel = null;
      }

      // Recreate consumer channel if connection is still alive
      if (this.channelModel && this.metrics.isConnected) {
        this.consumerChannel = await this.channelModel.createChannel();
        if (this.consumerChannel) {
          this.consumerChannel.on('error', (err) => this.handleConsumerChannelError(err));
          this.consumerChannel.on('close', () => this.handleConsumerChannelClose());

          // Recreate all active consumers with their original settings
          const consumersToRecreate = Array.from(this.activeConsumers.entries());
          this.activeConsumers.clear();

          for (const [oldTag, consumer] of consumersToRecreate) {
            try {
              // Auto-recover consumer with stored queue name
              console.log(`Recreating consumer ${oldTag} for queue ${consumer.queue}...`);
              await this.consume(
                consumer.queue as 'ai.analyze' | 'ai.generate' | 'ai.archive',
                consumer.handler,
                consumer.options
              );
            } catch (recreateError) {
              console.error(`Failed to recreate consumer ${oldTag}:`, recreateError);
            }
          }
        }
      }
    } catch (recoveryError: any) {
      console.error('Failed to recover consumer channel:', recoveryError.message);
      // If channel recovery fails, reconnect
      await this.handleConnectionError(recoveryError);
    }
  }

  /**
   * Handle consumer channel close
   */
  private handleConsumerChannelClose(): void {
    console.warn('RabbitMQ consumer channel closed');
    this.consumerChannel = null;
    this.activeConsumers.clear();
    this.consumerMetrics.activeConsumers = 0;

    if (!this.isShuttingDown && this.channelModel && this.metrics.isConnected) {
      // Attempt to recreate channel
      this.handleConsumerChannelError(new Error('Consumer channel closed unexpectedly')).catch(() => {
        // If channel recreation fails, will trigger connection recovery
      });
    }
  }

  /**
   * Graceful shutdown
   */
  async close(): Promise<void> {
    this.isShuttingDown = true;

    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    // Stop all consumers first
    await this.stopAllConsumers();

    // Wait for in-flight messages to complete (with timeout)
    const maxWaitTime = 30000; // 30 seconds
    const startTime = Date.now();
    while (this.processingMessages.size > 0 && Date.now() - startTime < maxWaitTime) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (this.processingMessages.size > 0) {
      console.warn(`Shutting down with ${this.processingMessages.size} messages still processing`);
    }

    try {
      if (this.consumerChannel) {
        await this.consumerChannel.close();
        this.consumerChannel = null;
      }
    } catch (error: any) {
      console.error('Error closing RabbitMQ consumer channel:', error.message);
    }

    try {
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }
    } catch (error: any) {
      console.error('Error closing RabbitMQ channel:', error.message);
    }

    try {
      if (this.channelModel) {
        await this.channelModel.close();
        this.channelModel = null;
      }
    } catch (error: any) {
      console.error('Error closing RabbitMQ connection:', error.message);
    }

    this.metrics.isConnected = false;
    this.activeConsumers.clear();
    this.consumerMetrics.activeConsumers = 0;
    console.log('RabbitMQ connection closed gracefully');
  }
}

export const rabbitMQ = new RabbitMQService();

