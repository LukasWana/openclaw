/**
 * Morning Report Data Collector
 * Aggregates real data from various sources for daily reports
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type {
  MorningReportData,
  VideoSummary,
  ConversationSummary,
  MemorySummary,
  DailyStats,
} from './morning-report-types.js';

/**
 * Collect data for morning report from yesterday
 */
export async function collectMorningReportData(
  yesterday: Date = new Date(Date.now() - 24 * 60 * 60 * 1000),
): Promise<MorningReportData> {
  const videos = await collectYesterdayVideos(yesterday);
  const conversations = await collectYesterdayConversations(yesterday);
  const memory = await collectMemorySummary();
  const stats = calculateDailyStats(videos, conversations, memory);

  return {
    date: yesterday,
    videos,
    conversations,
    memory,
    stats,
  };
}

/**
 * Collect videos transcribed yesterday
 */
async function collectYesterdayVideos(date: Date): Promise<VideoSummary[]> {
  // For now, return empty array - we'd need to store transcription history
  // In production, this would query a database or log files
  // TODO: Implement transcription history storage

  return [];
}

/**
 * Collect conversations from yesterday
 */
async function collectYesterdayConversations(date: Date): Promise<ConversationSummary[]> {
  // For now, return empty array - we'd need to access chat logs
  // In production, this would query Telegram/Discord message history
  // TODO: Implement conversation history access

  return [];
}

/**
 * Collect active memory summary
 */
async function collectMemorySummary(): Promise<MemorySummary> {
  // For now, return basic memory summary
  // In production, this would query Active Memory system
  // TODO: Integrate with Active Memory

  return {
    keyInsights: [],
    userPreferences: [],
    activeConcepts: [],
  };
}

/**
 * Calculate daily statistics
 */
function calculateDailyStats(
  videos: VideoSummary[],
  conversations: ConversationSummary[],
  memory: MemorySummary,
): DailyStats {
  return {
    videosTranscribed: videos.length,
    messagesProcessed: conversations.reduce((sum, c) => sum + c.messageCount, 0),
    activeConcepts: memory.activeConcepts.length,
    totalDuration: videos.reduce((sum, v) => sum + v.duration, 0),
  };
}

/**
 * Simple storage for transcription history (for demo purposes)
 */
export class TranscriptionHistory {
  private historyPath: string;

  constructor() {
    this.historyPath = join(tmpdir(), 'youtube-transcriptions.json');
  }

  async addTranscription(videoId: string, data: any): Promise<void> {
    let history: any[] = [];

    try {
      const content = await fs.readFile(this.historyPath, 'utf-8');
      history = JSON.parse(content);
    } catch {
      // File doesn't exist or is invalid, start fresh
    }

    history.push({
      ...data,
      videoId,
      timestamp: new Date().toISOString(),
    });

    await fs.writeFile(this.historyPath, JSON.stringify(history, null, 2));
  }

  async getYesterdayTranscriptions(date: Date): Promise<any[]> {
    try {
      const content = await fs.readFile(this.historyPath, 'utf-8');
      const history: any[] = JSON.parse(content);

      const startOfDay = new Date(date.setHours(0, 0, 0, 0));
      const endOfDay = new Date(date.setHours(23, 59, 59, 999));

      return history.filter(item => {
        const timestamp = new Date(item.timestamp);
        return timestamp >= startOfDay && timestamp <= endOfDay;
      });
    } catch {
      return [];
    }
  }
}