/**
 * Multi-threaded Worker Pool Manager
 * Distributes processing across CPU cores for maximum performance
 */

interface WorkerTask {
  id: string;
  data: any;
  resolve: (result: any) => void;
  reject: (error: Error) => void;
  startTime: number;
}

interface WorkerInfo {
  worker: Worker;
  busy: boolean;
  currentTask: WorkerTask | null;
}

export class WorkerPool {
  private workers: WorkerInfo[] = [];
  private taskQueue: WorkerTask[] = [];
  private nextTaskId = 0;
  private maxWorkers: number;

  constructor(workerScript: string, maxWorkers?: number) {
    // Use CPU core count or default to 4
    this.maxWorkers = maxWorkers || Math.max(2, navigator.hardwareConcurrency || 4);
    console.log(`🚀 Initializing worker pool with ${this.maxWorkers} workers`);
    
    this.initializeWorkers(workerScript);
  }

  private initializeWorkers(workerScript: string): void {
    for (let i = 0; i < this.maxWorkers; i++) {
      try {
        const worker = new Worker(workerScript);
        const workerInfo: WorkerInfo = {
          worker,
          busy: false,
          currentTask: null
        };

        worker.onmessage = (e) => this.handleWorkerMessage(workerInfo, e);
        worker.onerror = (e) => this.handleWorkerError(workerInfo, e);

        this.workers.push(workerInfo);
        console.log(`✅ Worker ${i + 1} initialized`);
      } catch (error) {
        console.error(`Failed to create worker ${i + 1}:`, error);
      }
    }
  }

  private handleWorkerMessage(workerInfo: WorkerInfo, event: MessageEvent): void {
    const { type, taskId, result, error, progress } = event.data;

    if (!workerInfo.currentTask) return;

    switch (type) {
      case 'complete':
        if (workerInfo.currentTask.id === taskId) {
          const task = workerInfo.currentTask;
          const processingTime = Date.now() - task.startTime;
          console.log(`📊 Task ${taskId} completed in ${processingTime}ms`);
          
          task.resolve(result);
          this.releaseWorker(workerInfo);
          this.processNextTask();
        }
        break;

      case 'error':
        if (workerInfo.currentTask.id === taskId) {
          workerInfo.currentTask.reject(new Error(error));
          this.releaseWorker(workerInfo);
          this.processNextTask();
        }
        break;

      case 'progress':
        // Progress updates don't complete the task
        if (workerInfo.currentTask.id === taskId && this.onProgress) {
          this.onProgress({
            taskId,
            progress: progress.progress,
            stage: progress.stage,
            processedRows: progress.processedRows,
            totalRows: progress.totalRows
          });
        }
        break;
    }
  }

  private handleWorkerError(workerInfo: WorkerInfo, error: ErrorEvent): void {
    console.error('Worker error:', error);
    
    if (workerInfo.currentTask) {
      workerInfo.currentTask.reject(new Error(`Worker error: ${error.message}`));
      this.releaseWorker(workerInfo);
      this.processNextTask();
    }
  }

  private releaseWorker(workerInfo: WorkerInfo): void {
    workerInfo.busy = false;
    workerInfo.currentTask = null;
  }

  private processNextTask(): void {
    if (this.taskQueue.length === 0) return;

    const availableWorker = this.workers.find(w => !w.busy);
    if (!availableWorker) return;

    const task = this.taskQueue.shift()!;
    availableWorker.busy = true;
    availableWorker.currentTask = task;

    availableWorker.worker.postMessage({
      taskId: task.id,
      ...task.data
    });
  }

  public onProgress?: (progress: {
    taskId: string;
    progress: number;
    stage: string;
    processedRows: number;
    totalRows: number;
  }) => void;

  /**
   * Execute task on available worker
   */
  async execute<T>(data: any): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const taskId = `task_${this.nextTaskId++}`;
      const task: WorkerTask = {
        id: taskId,
        data,
        resolve,
        reject,
        startTime: Date.now()
      };

      this.taskQueue.push(task);
      this.processNextTask();
    });
  }

  /**
   * Execute multiple tasks in parallel
   */
  async executeParallel<T>(tasks: any[]): Promise<T[]> {
    const promises = tasks.map(task => this.execute<T>(task));
    return Promise.all(promises);
  }

  /**
   * Execute tasks with streaming results
   */
  async executeStream<T>(
    tasks: any[],
    onResult: (result: T, index: number) => void
  ): Promise<void> {
    const promises = tasks.map((task, index) => 
      this.execute<T>(task).then(result => onResult(result, index))
    );
    await Promise.all(promises);
  }

  /**
   * Get pool statistics
   */
  getStats(): {
    totalWorkers: number;
    busyWorkers: number;
    queueLength: number;
    utilization: number;
  } {
    const busyWorkers = this.workers.filter(w => w.busy).length;
    return {
      totalWorkers: this.workers.length,
      busyWorkers,
      queueLength: this.taskQueue.length,
      utilization: (busyWorkers / this.workers.length) * 100
    };
  }

  /**
   * Terminate all workers and cleanup
   */
  terminate(): void {
    console.log('🛑 Terminating worker pool...');
    
    this.workers.forEach((workerInfo, index) => {
      if (workerInfo.currentTask) {
        workerInfo.currentTask.reject(new Error('Worker pool terminated'));
      }
      workerInfo.worker.terminate();
      console.log(`❌ Worker ${index + 1} terminated`);
    });

    this.workers = [];
    this.taskQueue = [];
    console.log('✅ Worker pool terminated');
  }
}

/**
 * Detect optimal worker configuration based on system capabilities
 */
export function detectOptimalWorkerCount(): number {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (performance as any).memory?.usedJSHeapSize || 0;
  
  // For large datasets, use more workers but leave some cores free
  let optimalCount = Math.max(2, Math.floor(cores * 0.8));
  
  // Adjust based on available memory
  if (memory > 500 * 1024 * 1024) { // If using > 500MB
    optimalCount = Math.max(2, Math.floor(cores * 0.6));
  }
  
  console.log(`💡 Detected optimal worker count: ${optimalCount} (available cores: ${cores})`);
  return optimalCount;
}