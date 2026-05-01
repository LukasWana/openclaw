/**
 * Morning Report Real Data Integration
 * Connects to actual chat logs, Active Memory, and real-time data sources
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type {
  VideoSummary,
  ConversationSummary,
  MemorySummary,
  MorningReportData,
  DailyStats,
} from './morning-report-types.js';
import { TranscriptionHistory } from './morning-report-collector.js';

/**
 * Collect real data from various sources
 */
export async function collectRealMorningReportData(
  yesterday: Date = new Date(Date.now() - 24 * 60 * 60 * 1000),
  options: {
    includeVideos?: boolean;
    includeConversations?: boolean;
    includeMemory?: boolean;
  } = {},
): Promise<MorningReportData> {
  const videos = options.includeVideos !== false ? await collectRealVideos(yesterday) : [];
  const conversations = options.includeConversations !== false ? await collectRealConversations(yesterday) : [];
  const memory = options.includeMemory !== false ? await collectRealMemory() : await getDefaultMemory();

  // Calculate stats
  const stats: DailyStats = {
    videosTranscribed: videos.length,
    messagesProcessed: conversations.reduce((sum, c) => sum + c.messageCount, 0),
    activeConcepts: memory.activeConcepts.length,
    totalDuration: videos.reduce((sum, v) => sum + v.duration, 0),
  };

  return {
    date: yesterday,
    videos,
    conversations,
    memory,
    stats,
  };
}

/**
 * Collect real videos from transcription history
 */
async function collectRealVideos(date: Date): Promise<VideoSummary[]> {
  const history = new TranscriptionHistory();
  const transcriptions = await history.getYesterdayTranscriptions(date);

  return transcriptions.map(trans => ({
    videoId: trans.videoId,
    title: trans.title || 'Unknown Title',
    url: `https://youtu.be/${trans.videoId}`,
    transcript: trans.transcript || '',
    duration: trans.duration || 0,
    language: trans.language || 'unknown',
    transcribedAt: new Date(trans.timestamp),
  }));
}

/**
 * Collect real conversations from logs
 */
async function collectRealConversations(date: Date): Promise<ConversationSummary[]> {
  const conversations: ConversationSummary[] = [];

  // Try to read OpenClaw command logs
  try {
    const logPath = join(process.env.HOME || '', '.openclaw', 'logs', 'commands.log');
    const logContent = await fs.readFile(logPath, 'utf-8');

    // Parse log entries for yesterday
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const endOfDay = new Date(date.setHours(23, 59, 59, 999));

    const logLines = logContent.split('\n').filter(line => line.trim());
    const yesterdayLogs = logLines.filter(line => {
      try {
        const logEntry = JSON.parse(line);
        const logTime = new Date(logEntry.timestamp);
        return logTime >= startOfDay && logTime <= endOfDay;
      } catch {
        return false;
      }
    });

    // Group by source and count
    const sourceCounts = new Map<string, number>();
    for (const logLine of yesterdayLogs) {
      try {
        const logEntry = JSON.parse(logLine);
        const source = logEntry.source || 'unknown';
        sourceCounts.set(source, (sourceCounts.get(source) || 0) + 1);
      } catch {}
    }

    // Create conversation summaries
    for (const [source, count] of sourceCounts) {
      const platform = source === 'telegram' ? 'telegram' : source === 'discord' ? 'discord' : 'telegram';
      conversations.push({
        platform,
        messageCount: count,
        topics: extractTopicsFromLogs(yesterdayLogs),
        summary: generateConversationSummary(source, count),
        timestamp: date,
      });
    }
  } catch (error) {
    console.warn('Could not read command logs:', error);
  }

  return conversations;
}

/**
 * Extract topics from log entries
 */
function extractTopicsFromLogs(logLines: string[]): string[] {
  const topics = new Set<string>();

  for (const line of logLines) {
    try {
      const logEntry = JSON.parse(line);
      if (logEntry.action === 'new') {
        const source = logEntry.source;
        if (source && !topics.has(source)) {
          topics.add(source);
        }
      }
    } catch {}
  }

  return Array.from(topics).slice(0, 5); // Limit to 5 topics
}

/**
 * Generate conversation summary
 */
function generateConversationSummary(source: string, count: number): string {
  const summaries: Record<string, string> = {
    telegram: `${count} nových interakcí přes Telegram`,
    discord: `${count} nových interakcí přes Discord`,
    webchat: `${count} nových interakcí přes Web UI`,
  };

  return summaries[source] || `${count} zpráv z ${source}`;
}

/**
 * Collect real memory data
 */
async function collectRealMemory(): Promise<MemorySummary> {
  // Try to read memory files if they exist
  const memoryDir = join(process.env.HOME || '', '.claude', 'projects', 'C--work-projects-openclaw-kolodej-pc', 'memory');

  try {
    const files = await fs.readdir(memoryDir);
    const memoryFiles = files.filter(f => f.endsWith('.md'));

    const insights: string[] = [];
    const preferences: string[] = [];
    const concepts: string[] = [];

    for (const file of memoryFiles.slice(0, 10)) { // Limit to 10 files
      try {
        const content = await fs.readFile(join(memoryDir, file), 'utf-8');
        const frontmatter = extractFrontmatter(content);

        if (frontmatter.type === 'feedback') {
          insights.push(extractTitle(content));
        } else if (frontmatter.type === 'project') {
          concepts.push(extractTitle(content));
        } else if (frontmatter.type === 'user') {
          preferences.push(extractTitle(content));
        }
      } catch {}
    }

    return {
      keyInsights: insights.slice(0, 3),
      userPreferences: preferences.slice(0, 3),
      activeConcepts: concepts.slice(0, 5),
    };
  } catch (error) {
    console.warn('Could not read memory files:', error);
    return await getDefaultMemory();
  }
}

/**
 * Get default memory summary
 */
async function getDefaultMemory(): Promise<MemorySummary> {
  return {
    keyInsights: [
      'YouTube audio transkripce funkční',
      'Deepgram + Groq hybrid řešení',
    ],
    userPreferences: [
      'Ranní přehledy v 8:00',
      'KISS principy',
    ],
    activeConcepts: [
      'YouTube',
      'Transkripce',
      'Telegram',
      'Deepgram',
      'Groq',
    ],
  };
}

/**
 * Extract frontmatter from markdown content
 */
function extractFrontmatter(content: string): Record<string, any> {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---/;
  const match = content.match(frontmatterRegex);

  if (!match) return {};

  try {
    // Simple YAML parsing (just key-value pairs)
    const lines = match[1].split('\n');
    const result: Record<string, any> = {};

    for (const line of lines) {
      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        const key = line.slice(0, colonIndex).trim();
        const value = line.slice(colonIndex + 1).trim();
        result[key] = value;
      }
    }

    return result;
  } catch {
    return {};
  }
}

/**
 * Extract title from markdown content
 */
function extractTitle(content: string): string {
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('# ')) {
      return trimmed.slice(2);
    }
  }

  // Fallback to first non-empty line
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('---')) {
      return trimmed.slice(0, 50) + (trimmed.length > 50 ? '...' : '');
    }
  }

  return 'Untitled';
}