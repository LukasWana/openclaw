/**
 * Morning Report Scheduler
 * Simple scheduling system for daily morning reports
 */

import type { MorningReportConfig } from './morning-report-types.js';
import { collectMorningReportData } from './morning-report-collector.js';
import { generateMorningReport } from './morning-report-generator.js';

export interface ScheduledTask {
  id: string;
  name: string;
  scheduleTime: string; // "08:00"
  lastRun: Date | null;
  nextRun: Date | null;
  enabled: boolean;
}

/**
 * Simple in-memory scheduler (for demo)
 */
export class MorningReportScheduler {
  private tasks: Map<string, ScheduledTask> = new Map();
  private intervalId: NodeJS.Timeout | null = null;

  /**
   * Schedule a morning report task
   */
  scheduleTask(task: ScheduledTask): void {
    this.tasks.set(task.id, task);
    this.updateNextRun(task.id);
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.intervalId) {
      return; // Already running
    }

    // Check every minute for tasks to run
    this.intervalId = setInterval(() => {
      this.checkAndRunTasks();
    }, 60 * 1000); // 1 minute
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Check and run scheduled tasks
   */
  private async checkAndRunTasks(): Promise<void> {
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    for (const [id, task] of this.tasks) {
      if (!task.enabled) continue;
      if (task.nextRun && new Date() >= task.nextRun) {
        await this.runTask(id);
      }
    }
  }

  /**
   * Run a specific task
   */
  private async runTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) return;

    console.log(`Running morning report task: ${task.name}`);

    try {
      // Collect data
      const data = await collectMorningReportData();

      // Generate report
      const report = generateMorningReport(data);

      // TODO: Send to Telegram
      console.log('Generated morning report:');
      console.log(report);

      // Update last run and schedule next run
      task.lastRun = new Date();
      this.updateNextRun(taskId);
    } catch (error) {
      console.error(`Error running morning report task: ${error}`);
    }
  }

  /**
   * Update next run time for a task
   */
  private updateNextRun(taskId: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    const now = new Date();
    const [hours, minutes] = task.scheduleTime.split(':').map(Number);

    const nextRun = new Date(now);
    nextRun.setHours(hours, minutes, 0, 0);

    // If the time has passed today, schedule for tomorrow
    if (nextRun <= now) {
      nextRun.setDate(nextRun.getDate() + 1);
    }

    task.nextRun = nextRun;
  }

  /**
   * Get task status
   */
  getTaskStatus(taskId: string): ScheduledTask | null {
    return this.tasks.get(taskId) || null;
  }

  /**
   * Get all tasks
   */
  getAllTasks(): ScheduledTask[] {
    return Array.from(this.tasks.values());
  }
}

/**
 * Create default morning report task
 */
export function createMorningReportTask(config: MorningReportConfig): ScheduledTask {
  return {
    id: 'morning-report-daily',
    name: 'Daily Morning Report',
    scheduleTime: config.scheduleTime,
    lastRun: null,
    nextRun: null,
    enabled: config.enabled,
  };
}