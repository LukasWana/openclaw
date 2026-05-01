import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/**
 * Generate a random temporary file path.
 */
function buildRandomTempFilePath(options: { prefix?: string; extension?: string }): string {
  const randomStr = Math.random().toString(36).substring(2, 10);
  const prefix = options.prefix || 'temp';
  const ext = options.extension || '.tmp';
  const filename = `${prefix}-${randomStr}${ext}`;
  return join(tmpdir(), filename);
}

export interface AudioDownloadResult {
  filePath: string;
  duration: number;
  mimeType: string;
}

export interface TranscriptionResult {
  text: string;
  language: string;
  duration: number;
}

const DEFAULT_MAX_DURATION_MINUTES = 30;
const MAX_MAX_DURATION_MINUTES = 120;

/**
 * Check if yt-dlp is available on the system.
 */
export async function checkYtDlpAvailability(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('yt-dlp', ['--version'], { stdio: 'ignore' });
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

/**
 * Get video duration in seconds using yt-dlp.
 */
export async function getVideoDuration(videoId: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const args = [
      '--get-duration',
      '--no-playlist',
      `https://youtu.be/${videoId}`,
    ];

    const proc = spawn('yt-dlp', args);
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`yt-dlp failed to get duration: ${stderr.trim()}`));
        return;
      }

      const durationStr = stdout.trim();
      const parts = durationStr.split(':').map(Number);

      let duration: number;
      if (parts.length === 3) {
        const [hours, minutes, seconds] = parts;
        duration = hours * 3600 + minutes * 60 + seconds;
      } else if (parts.length === 2) {
        const [minutes, seconds] = parts;
        duration = minutes * 60 + seconds;
      } else {
        duration = parts[0] || 0;
      }

      resolve(duration);
    });

    proc.on('error', (err) => {
      reject(new Error(`Failed to execute yt-dlp: ${err.message}`));
    });
  });
}

/**
 * Download audio from YouTube using yt-dlp.
 */
export async function downloadYouTubeAudio(
  videoId: string,
  maxDurationMinutes: number = DEFAULT_MAX_DURATION_MINUTES,
): Promise<AudioDownloadResult> {
  // Check duration first
  const duration = await getVideoDuration(videoId);
  const maxDurationSeconds = maxDurationMinutes * 60;

  if (duration > maxDurationSeconds) {
    throw new Error(
      `Video too long: ${Math.round(duration / 60)} minutes. ` +
      `Maximum allowed: ${maxDurationMinutes} minutes.`
    );
  }

  // Create temp file
  const tempFile = buildRandomTempFilePath({ prefix: 'youtube-audio', extension: '.mp3' });

  return new Promise((resolve, reject) => {
    const args = [
      '-x', // Extract audio
      '--audio-format', 'mp3',
      '--audio-quality', '0', // Best quality
      '--no-playlist',
      '--quiet',
      '--no-warnings',
      '-o', tempFile,
      `https://youtu.be/${videoId}`,
    ];

    const proc = spawn('yt-dlp', args);
    let stderr = '';

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        // Clean up temp file on failure
        fs.unlink(tempFile).catch(() => {});
        reject(new Error(`yt-dlp download failed: ${stderr.trim() || 'Unknown error'}`));
        return;
      }

      resolve({
        filePath: tempFile,
        duration,
        mimeType: 'audio/mpeg', // mp3
      });
    });

    proc.on('error', (err) => {
      // Clean up temp file on error
      fs.unlink(tempFile).catch(() => {});
      reject(new Error(`Failed to execute yt-dlp: ${err.message}`));
    });
  });
}

/**
 * Transcribe audio file using Deepgram API.
 */
async function transcribeWithDeepgram(
  buffer: Buffer,
  mimeType: string,
  apiKey: string,
): Promise<{ text: string; language: string; provider: string }> {
  const response = await fetch('https://api.deepgram.com/v1/listen?model=nova-2', {
    method: 'POST',
    headers: {
      'Authorization': `Token ${apiKey}`,
      'Content-Type': mimeType,
    },
    body: buffer,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Deepgram API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();

  if (!result.results?.channels?.[0]?.alternatives?.[0]?.transcript) {
    throw new Error('No transcription in Deepgram response');
  }

  return {
    text: result.results.channels[0].alternatives[0].transcript.trim(),
    language: result.results.channels[0].detected_language || 'unknown',
    provider: 'deepgram',
  };
}

/**
 * Transcribe audio file using Groq Whisper API.
 */
async function transcribeWithGroq(
  buffer: Buffer,
  mimeType: string,
  apiKey: string,
): Promise<{ text: string; language: string; provider: string }> {
  const formData = new FormData();
  formData.append('file', new Blob([buffer], { type: mimeType }), 'audio.mp3');
  formData.append('model', 'whisper-large-v3-turbo');
  formData.append('response_format', 'json');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
    },
    body: formData as any,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq API error: ${response.status} ${errorText}`);
  }

  const result = await response.json();

  if (!result.text) {
    throw new Error('No transcription in Groq response');
  }

  return {
    text: result.text.trim(),
    language: result.language || 'unknown',
    provider: 'groq',
  };
}

/**
 * Transcribe audio file with Deepgram primary, Groq fallback.
 */
export async function transcribeAudioFile(
  filePath: string,
  mimeType: string,
  deepgramApiKey: string,
  groqApiKey?: string,
): Promise<{ text: string; language: string; provider: string }> {
  const buffer = await fs.readFile(filePath);

  // Try Deepgram first
  try {
    console.log('Trying Deepgram transcription...');
    return await transcribeWithDeepgram(buffer, mimeType, deepgramApiKey);
  } catch (deepgramError) {
    console.warn(`Deepgram failed: ${deepgramError}`);

    // Fallback to Groq if API key provided
    if (groqApiKey) {
      console.log('Falling back to Groq transcription...');
      try {
        return await transcribeWithGroq(buffer, mimeType, groqApiKey);
      } catch (groqError) {
        throw new Error(`Both providers failed. Deepgram: ${deepgramError}, Groq: ${groqError}`);
      }
    }

    throw deepgramError;
  }
}

/**
 * Clean up temporary file.
 */
export async function cleanupTempFile(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (err) {
    // Ignore cleanup errors
    console.warn(`Failed to cleanup temp file ${filePath}:`, err);
  }
}

/**
 * Main pipeline: Download YouTube audio and transcribe it using Deepgram (primary) with Groq fallback.
 */
export async function youtubeAudioToTranscription(
  videoId: string,
  deepgramApiKey: string,
  groqApiKey?: string,
  maxDurationMinutes: number = DEFAULT_MAX_DURATION_MINUTES,
): Promise<TranscriptionResult> {
  let tempFile: string | null = null;

  try {
    // Download audio
    const downloadResult = await downloadYouTubeAudio(videoId, maxDurationMinutes);
    tempFile = downloadResult.filePath;

    // Transcribe with Deepgram primary, Groq fallback
    const transcription = await transcribeAudioFile(
      downloadResult.filePath,
      downloadResult.mimeType,
      deepgramApiKey,
      groqApiKey,
    );

    return {
      text: transcription.text,
      language: transcription.language,
      duration: downloadResult.duration,
    };
  } finally {
    // Always cleanup
    if (tempFile) {
      await cleanupTempFile(tempFile);
    }
  }
}