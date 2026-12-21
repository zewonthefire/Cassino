// A fixed pool of worker threads with a simple job queue.

import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { Job, JobResult } from './worker.ts';

export function defaultThreads(): number {
  return availableParallelism();
}

interface Pending {
  job: Job;
  resolve: (r: JobResult) => void;
  reject: (e: Error) => void;
}

export class Pool {
  workers: Worker[] = [];
  idle: Worker[] = [];
  queue: Pending[] = [];
  running = new Map<Worker, Pending>();
  closed = false;

  constructor(threads: number) {
    const url = new URL('./worker.ts', import.meta.url);
    for (let i = 0; i < threads; i++) {
      const w = new Worker(url);
      w.on('message', (r: JobResult) => this.done(w, r));
      w.on('error', (e: Error) => {
        const p = this.running.get(w);
        this.running.delete(w);
        if (p) p.reject(e);
      });
      this.workers.push(w);
      this.idle.push(w);
    }
  }

  run(job: Job): Promise<JobResult> {
    return new Promise((resolve, reject) => {
      this.queue.push({ job, resolve, reject });
      this.pump();
    });
  }

  /** Run all jobs; onResult is called as each finishes. */
  runAll(jobs: Job[], onResult?: (r: JobResult) => void): Promise<JobResult[]> {
    return Promise.all(
      jobs.map((j) =>
        this.run(j).then((r) => {
          if (r.error) throw new Error(r.error);
          if (onResult) onResult(r);
          return r;
        }),
      ),
    );
  }

  private pump(): void {
    while (!this.closed && this.idle.length && this.queue.length) {
      const w = this.idle.pop() as Worker;
      const p = this.queue.shift() as Pending;
      this.running.set(w, p);
      w.postMessage(p.job);
    }
  }

  private done(w: Worker, r: JobResult): void {
    const p = this.running.get(w);
    this.running.delete(w);
    this.idle.push(w);
    if (p) p.resolve(r);
    this.pump();
  }

  async close(): Promise<void> {
    this.closed = true;
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}

/** Split deck seeds into job-sized chunks. */
export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
