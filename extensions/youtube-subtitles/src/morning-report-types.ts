/**
 * Morning Report Data Structures
 */

export interface MorningReportData {
  date: Date;
  videos: VideoSummary[];
  conversations: ConversationSummary[];
  memory: MemorySummary;
  stats: DailyStats;
}

export interface VideoSummary {
  videoId: string;
  title: string;
  url: string;
  transcript: string;
  duration: number;
  language: string;
  transcribedAt: Date;
}

export interface ConversationSummary {
  platform: 'telegram' | 'discord';
  messageCount: number;
  topics: string[];
  summary: string;
  timestamp: Date;
}

export interface MemorySummary {
  keyInsights: string[];
  userPreferences: string[];
  activeConcepts: string[];
}

export interface DailyStats {
  videosTranscribed: number;
  messagesProcessed: number;
  activeConcepts: number;
  totalDuration: number;
}

export interface MorningReportConfig {
  enabled: boolean;
  scheduleTime: string; // "08:00"
  timezone: string;
  includeVideos: boolean;
  includeConversations: boolean;
  includeMemory: boolean;
  recipientChatId?: string;
}