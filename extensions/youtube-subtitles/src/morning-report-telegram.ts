/**
 * Morning Report Telegram Delivery
 * Sends formatted morning reports to Telegram
 */

import type { MorningReportData } from './morning-report-types.js';
import { generateMorningReport, generateSimpleMorningReport } from './morning-report-generator.js';

/**
 * Simple markdown to HTML converter for Telegram
 */
function markdownToTelegramHtml(markdown: string): string {
  let html = markdown;

  // Escape HTML entities
  html = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Convert bold: **text** → <b>text</b>
  html = html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

  // Convert italic: *text* → <i>text</i>
  html = html.replace(/\*([^*]+)\*/g, '<i>$1</i>');

  // Convert links: [text](url) → <a href="url">text</a>
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // Convert newlines to <br>
  html = html.replace(/\n/g, '<br>');

  return html;
}

/**
 * Send morning report to Telegram
 */
export async function sendMorningReportToTelegram(
  data: MorningReportData,
  chatId: string,
  telegramApiToken: string,
  options: {
    simple?: boolean;
    silent?: boolean;
  } = {},
): Promise<void> {
  // Generate report markdown
  const markdown = options.simple
    ? generateSimpleMorningReport(data)
    : generateMorningReport(data);

  // Convert to Telegram HTML
  const html = markdownToTelegramHtml(markdown);

  // Split into chunks if needed (Telegram limit is 4096 characters)
  const chunks = splitIntoChunks(html, 4000);

  // Send each chunk
  for (let i = 0; i < chunks.length; i++) {
    await sendTelegramMessage(
      telegramApiToken,
      chatId,
      chunks[i],
      i === chunks.length - 1 ? options.silent : true, // Only silence last message
    );
  }
}

/**
 * Send message to Telegram API
 */
async function sendTelegramMessage(
  apiToken: string,
  chatId: string,
  text: string,
  silent: boolean = false,
): Promise<void> {
  const url = `https://api.telegram.org/bot${apiToken}/sendMessage`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_notification: silent,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Telegram API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();

  if (!result.ok) {
    throw new Error(`Telegram API error: ${result.description}`);
  }
}

/**
 * Split text into chunks respecting Telegram limits
 */
function splitIntoChunks(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) {
    return [text];
  }

  const chunks: string[] = [];
  let currentChunk = '';

  // Split by newlines to preserve formatting
  const lines = text.split('\n');

  for (const line of lines) {
    if ((currentChunk + line + '\n').length > maxLength) {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      currentChunk = line + '\n';
    } else {
      currentChunk += line + '\n';
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}

/**
 * Test Telegram delivery
 */
export async function testTelegramDelivery(
  telegramApiToken: string,
  chatId: string,
): Promise<void> {
  console.log('🧪 Testing Telegram delivery...\n');

  const testData: MorningReportData = {
    date: new Date(),
    videos: [
      {
        videoId: 'test123',
        title: 'Test Video',
        url: 'https://youtu.be/test123',
        transcript: 'This is a test transcript for morning report delivery.',
        duration: 120,
        language: 'en',
        transcribedAt: new Date(),
      },
    ],
    conversations: [],
    memory: {
      keyInsights: ['Test insight 1', 'Test insight 2'],
      userPreferences: ['Test preference'],
      activeConcepts: ['Test', 'Telegram', 'Delivery'],
    },
    stats: {
      videosTranscribed: 1,
      messagesProcessed: 0,
      activeConcepts: 3,
      totalDuration: 120,
    },
  };

  try {
    await sendMorningReportToTelegram(testData, chatId, telegramApiToken, {
      simple: false,
      silent: false,
    });

    console.log('✅ Telegram delivery test successful!');
  } catch (error) {
    console.error('❌ Telegram delivery test failed:', error);
    throw error;
  }
}