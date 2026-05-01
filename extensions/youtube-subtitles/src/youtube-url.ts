/**
 * Extract a YouTube video ID from various URL formats.
 *
 * Supported formats:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 * - Plain video ID string (11 chars)
 */
const YOUTUBE_URL_PATTERNS = [
  // youtu.be/VIDEO_ID
  /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
  // youtube.com/watch?v=VIDEO_ID
  /(?:https?:\/\/)?(?:(?:www|m)\.)?youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})/,
  // youtube.com/embed/VIDEO_ID
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  // youtube.com/shorts/VIDEO_ID
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  // youtube.com/live/VIDEO_ID
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
  // youtube.com/v/VIDEO_ID
  /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
];

const PLAIN_VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;

export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();

  // Try plain video ID first
  if (PLAIN_VIDEO_ID.test(trimmed)) {
    return trimmed;
  }

  for (const pattern of YOUTUBE_URL_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Extract all YouTube video IDs from a block of text.
 */
export function extractAllVideoIds(text: string): string[] {
  const ids = new Set<string>();
  for (const pattern of YOUTUBE_URL_PATTERNS) {
    const globalPattern = new RegExp(pattern.source, "g");
    let match;
    while ((match = globalPattern.exec(text)) !== null) {
      if (match[1]) {
        ids.add(match[1]);
      }
    }
  }
  return [...ids];
}
