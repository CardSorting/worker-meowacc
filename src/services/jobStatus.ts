import { v4 as uuidv4 } from 'uuid';

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface JobInfo {
  jobId: string;
  status: JobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  result?: any;
  error?: string;
  queuePosition?: number;
  type?: 'analyze' | 'generate';
}

// In-memory store (replace with Redis in production for distributed systems)
const jobStore = new Map<string, JobInfo>();

export const jobStatus = {
  create(jobId: string, type?: 'analyze' | 'generate'): JobInfo {
    const job: JobInfo = {
      jobId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      type,
    };
    jobStore.set(jobId, job);
    return job;
  },

  get(jobId: string): JobInfo | undefined {
    return jobStore.get(jobId);
  },

  update(jobId: string, updates: Partial<JobInfo>): void {
    const job = jobStore.get(jobId);
    if (job) {
      Object.assign(job, updates);
      jobStore.set(jobId, job);
    }
  },

  setStatus(
    jobId: string,
    status: JobStatus,
    result?: any,
    error?: string
  ): void {
    const job = jobStore.get(jobId);
    if (job) {
      job.status = status;
      if (status === 'processing') {
        job.startedAt = new Date().toISOString();
      } else if (status === 'completed' || status === 'failed') {
        job.completedAt = new Date().toISOString();
      }
      if (result) job.result = result;
      if (error) job.error = error;
      jobStore.set(jobId, job);
    }
  },

  cancel(jobId: string): boolean {
    const job = jobStore.get(jobId);
    if (job && job.status === 'pending') {
      job.status = 'cancelled';
      jobStore.set(jobId, job);
      return true;
    }
    return false;
  },

  // Cleanup old jobs (older than 1 hour)
  cleanup(): void {
    const oneHourAgo = Date.now() - 3600000;
    for (const [jobId, job] of jobStore.entries()) {
      const createdAt = new Date(job.createdAt).getTime();
      if (createdAt < oneHourAgo && (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled')) {
        jobStore.delete(jobId);
      }
    }
  },
};

// Cleanup every 30 minutes
setInterval(() => {
  jobStatus.cleanup();
}, 30 * 60 * 1000);

