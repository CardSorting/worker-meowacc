import * as amqp from 'amqplib';
import { v4 as uuidv4 } from 'uuid';

export interface JobMessage {
  jobId: string;
  idempotencyKey?: string;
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
  private channel: amqp.ConfirmChannel | null = null;
  private readonly amqpUrl: string;
  private isConnecting: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private readonly heartbeatInterval: number = 60; // 60 seconds (CloudAMQP default)
  private readonly connectionTimeout: number = 10000; // 10 seconds
  private readonly metrics: ConnectionMetrics;
  private readonly circuitBreaker: CircuitBreakerState;
  private readonly circuitBreakerThreshold: number = 5;
  private readonly circuitBreakerTimeout: number = 60000; // 1 minute
  private isShuttingDown: boolean = false;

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
   * Publish job to queue with publisher confirms
   * Implements: Publisher confirms, drain handling, timeout, retry logic
   */
  async publishJob(
    queue: 'ai.analyze' | 'ai.generate' | 'ai.archive',
    payload: any,
    priority: number = 5,
    idempotencyKey?: string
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
   * Get queue depth with error handling
   */
  async getQueueDepth(queue: string): Promise<number> {
    if (!this.channel || !this.metrics.isConnected) {
      await this.connect();
    }

    if (!this.channel) {
      return 0;
    }

    try {
      const queueInfo = await this.channel.checkQueue(queue);
      return queueInfo.messageCount;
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
          return queueInfo.messageCount;
        } catch (retryError) {
          return 0;
        }
      }
      return 0;
    }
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
    console.log('RabbitMQ connection closed gracefully');
  }
}

export const rabbitMQ = new RabbitMQService();

