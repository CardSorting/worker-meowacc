# Multi-stage build for optimized production image
# Optimized for Cloud Run cold start performance
# Stage 1: Build stage
FROM node:18-slim AS builder

# Install build dependencies (minimal set for faster builds)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy package files first (better layer caching)
COPY package*.json ./
COPY tsconfig.json ./

# Install all dependencies (including dev dependencies for build)
# Use npm ci for faster, reproducible builds
RUN npm ci --prefer-offline --no-audit

# Copy source code (both worker and shared services)
COPY worker ./worker
COPY src ./src

# Build TypeScript (optimized for production)
RUN npm run build

# Stage 2: Production stage
# Optimized for Cloud Run cold start and pre-flight checks
FROM node:18-slim AS production

# Create non-root user for security (Cloud Run best practice)
RUN groupadd -r nodejs && useradd -r -g nodejs nodejs

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install only production dependencies
# Optimized for faster installs and smaller image
RUN npm ci --omit=dev --prefer-offline --no-audit --no-fund && \
    npm cache clean --force && \
    rm -rf /tmp/*

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Change ownership to non-root user
RUN chown -R nodejs:nodejs /app

# Switch to non-root user
USER nodejs

# Expose port (Cloud Run will set PORT env var)
EXPOSE 8080

# Set environment to production
ENV NODE_ENV=production

# Optimize Node.js for Cloud Run
# - Enable source map support for better error messages
# - Optimize memory settings
ENV NODE_OPTIONS="--enable-source-maps --max-old-space-size=1536"

# Health check (optimized for Cloud Run pre-flight)
# Fast timeout for quick health checks
HEALTHCHECK --interval=30s --timeout=2s --start-period=5s --retries=2 \
  CMD node -e "require('http').get('http://localhost:8080/health', {timeout: 1000}, (r) => {process.exit(r.statusCode === 200 ? 0 : 1)}).on('error', () => process.exit(1))"

# Run the compiled worker application
# Use exec form for proper signal handling (SIGTERM)
CMD ["node", "dist/worker/src/index.js"]

