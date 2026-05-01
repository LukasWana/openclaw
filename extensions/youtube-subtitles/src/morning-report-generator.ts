/**
 * Morning Report Generator
 * Creates formatted morning reports using Telegram formatting
 */

import type { MorningReportData } from './morning-report-types.js';

/**
 * Generate morning report as markdown
 */
export function generateMorningReport(data: MorningReportData): string {
  const dateStr = data.date.toLocaleDateString('cs-CZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  let markdown = `🌅 **Denní přehled** - ${dateStr}\n\n`;

  // Videos section
  if (data.videos.length > 0) {
    markdown += `🎵 **Nová videa** (${data.videos.length})\n`;
    for (const video of data.videos) {
      const duration = Math.round(video.duration / 60);
      const snippet = video.transcript.slice(0, 100) + '...';
      markdown += `• [${video.title}](${video.url}) (${duration}min)\n`;
      markdown += `  ${snippet}\n\n`;
    }
  } else {
    markdown += `🎵 **Nová videa** (0)\n• Žádná nová videa\n\n`;
  }

  // Conversations section
  if (data.conversations.length > 0) {
    markdown += `💬 **Konverzace** (${data.conversations.length})\n`;
    for (const conv of data.conversations) {
      const platform = conv.platform === 'telegram' ? '📱 Telegram' : '💻 Discord';
      markdown += `• ${platform} (${conv.messageCount} zpráv)\n`;
      markdown += `  ${conv.summary}\n\n`;
    }
  } else {
    markdown += `💬 **Konverzace** (0)\n• Žádné nové konverzace\n\n`;
  }

  // Memory section
  if (data.memory.keyInsights.length > 0 || data.memory.userPreferences.length > 0) {
    markdown += `🧠 **Active Memory**\n`;
    if (data.memory.keyInsights.length > 0) {
      markdown += `**Klíčové poznatky:**\n`;
      for (const insight of data.memory.keyInsights) {
        markdown += `• ${insight}\n`;
      }
    }
    if (data.memory.userPreferences.length > 0) {
      markdown += `**Preference:**\n`;
      for (const pref of data.memory.userPreferences) {
        markdown += `• ${pref}\n`;
      }
    }
    markdown += '\n';
  } else {
    markdown += `🧠 **Active Memory** (0)\n• Žádné aktivní koncepty\n\n`;
  }

  // Stats section
  markdown += `📊 **Statistiky**\n`;
  markdown += `• Videí transkribováno: ${data.stats.videosTranscribed}\n`;
  markdown += `• Zpráv zpracováno: ${data.stats.messagesProcessed}\n`;
  markdown += `• Aktivních konceptů: ${data.stats.activeConcepts}\n`;
  if (data.stats.totalDuration > 0) {
    const totalMinutes = Math.round(data.stats.totalDuration / 60);
    markdown += `• Celková délka: ${totalMinutes} minut\n`;
  }

  return markdown;
}

/**
 * Generate simple morning report (minimal version)
 */
export function generateSimpleMorningReport(data: MorningReportData): string {
  const dateStr = data.date.toLocaleDateString('cs-CZ', {
    day: 'numeric',
    month: 'short',
  });

  let markdown = `🌅 **Přehled** ${dateStr}\n\n`;

  if (data.videos.length > 0) {
    markdown += `🎵 ${data.videos.length} videí\n`;
  }

  if (data.stats.messagesProcessed > 0) {
    markdown += `💬 ${data.stats.messagesProcessed} zpráv\n`;
  }

  if (data.stats.activeConcepts > 0) {
    markdown += `🧠 ${data.stats.activeConcepts} konceptů\n`;
  }

  return markdown;
}

/**
 * Generate morning report for testing
 */
export function generateTestMorningReport(): string {
  const testData: MorningReportData = {
    date: new Date(),
    videos: [
      {
        videoId: 'jNQXAC9IVRw',
        title: 'Me at the zoo - First YouTube Video',
        url: 'https://youtu.be/jNQXAC9IVRw',
        transcript: 'alright so here we are one of the elephants cool thing about these guys...',
        duration: 19,
        language: 'en',
        transcribedAt: new Date(),
      },
    ],
    conversations: [
      {
        platform: 'telegram',
        messageCount: 15,
        topics: ['AI', 'transkripce', 'YouTube'],
        summary: 'Diskuse o YouTube audio transkripci',
        timestamp: new Date(),
      },
    ],
    memory: {
      keyInsights: ['Uživatel preferuje české titulky', 'AI asistent se zlepšuje'],
      userPreferences: ['Ranní přehledy v 8:00', 'Stručné formátování'],
      activeConcepts: ['YouTube', 'Deepgram', 'Groq'],
    },
    stats: {
      videosTranscribed: 1,
      messagesProcessed: 15,
      activeConcepts: 3,
      totalDuration: 19,
    },
  };

  return generateMorningReport(testData);
}