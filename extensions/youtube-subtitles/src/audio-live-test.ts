/**
 * Live test for YouTube audio transcription
 * Run with: bun extensions/youtube-subtitles/src/audio-live-test.ts
 * or: npx tsx extensions/youtube-subtitles/src/audio-live-test.ts
 *
 * This tests the complete pipeline: YouTube URL → audio download → Whisper transcription
 */
import { extractVideoId } from "./youtube-url.js";
import {
  checkYtDlpAvailability,
  getVideoDuration,
  downloadYouTubeAudio,
  transcribeAudioFile,
  cleanupTempFile,
  youtubeAudioToTranscription,
} from "./audio-transcription.js";

const TEST_VIDEO = "https://www.youtube.com/watch?v=jNQXAC9IVRw"; // "Me at the zoo" - first YouTube video, 19 seconds, has speech
const DEEPGRAM_API_KEY = process.env.DEEPGRAM_API_KEY || "";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";

async function main() {
  console.log("🎵 YouTube Audio Transcription Live Test (Hybrid: Deepgram → Groq)\n");

  // Check prerequisites
  console.log("--- Checking prerequisites ---");
  const ytDlpAvailable = await checkYtDlpAvailability();
  console.log(`yt-dlp available: ${ytDlpAvailable ? "✅" : "❌"}`);

  if (!ytDlpAvailable) {
    console.error("❌ yt-dlp not found. Install with: pip install yt-dlp");
    process.exit(1);
  }

  if (!DEEPGRAM_API_KEY && !GROQ_API_KEY) {
    console.error("❌ No API keys found. Need DEEPGRAM_API_KEY or GROQ_API_KEY");
    process.exit(1);
  }

  if (DEEPGRAM_API_KEY) {
    console.log("DEEPGRAM_API_KEY: ✅ (primary)");
  }
  if (GROQ_API_KEY) {
    console.log("GROQ_API_KEY: ✅ (fallback)");
  }

  // Extract video ID
  console.log("\n--- Video information ---");
  const videoId = extractVideoId(TEST_VIDEO);
  console.log(`Video ID: ${videoId}`);
  console.log(`URL: ${TEST_VIDEO}`);

  if (!videoId) {
    console.error("❌ Failed to extract video ID");
    process.exit(1);
  }

  // Get video duration
  console.log("\n--- Video duration ---");
  try {
    const duration = await getVideoDuration(videoId);
    console.log(`Duration: ${Math.round(duration / 60)} minutes (${duration} seconds)`);
  } catch (err) {
    console.error(`❌ Failed to get duration: ${err}`);
    process.exit(1);
  }

  // Test step-by-step pipeline
  console.log("\n--- Step 1: Download audio ---");
  let tempFile: string | null = null;
  try {
    const downloadResult = await downloadYouTubeAudio(videoId, 5); // 5 min max
    tempFile = downloadResult.filePath;
    console.log(`✅ Audio downloaded to: ${downloadResult.filePath}`);
    console.log(`   Duration: ${Math.round(downloadResult.duration)} seconds`);
    console.log(`   MIME type: ${downloadResult.mimeType}`);
  } catch (err) {
    console.error(`❌ Download failed: ${err}`);
    process.exit(1);
  }

  // Test transcription
  console.log("\n--- Step 2: Transcribe audio ---");
  try {
    const transcription = await transcribeAudioFile(
      tempFile!,
      "audio/mpeg",
      DEEPGRAM_API_KEY,
      GROQ_API_KEY || undefined,
    );
    console.log(`✅ Transcription complete (${transcription.provider})`);
    console.log(`   Language: ${transcription.language}`);
    console.log(`   Text preview: ${transcription.text.slice(0, 200)}...`);
  } catch (err) {
    console.error(`❌ Transcription failed: ${err}`);
    if (tempFile) await cleanupTempFile(tempFile);
    process.exit(1);
  }

  // Cleanup
  console.log("\n--- Step 3: Cleanup ---");
  if (tempFile) {
    await cleanupTempFile(tempFile);
    console.log(`✅ Cleaned up temp file`);
  }

  // Test full pipeline
  console.log("\n--- Full pipeline test ---");
  try {
    const result = await youtubeAudioToTranscription(
      videoId,
      DEEPGRAM_API_KEY,
      GROQ_API_KEY || undefined,
      5,
    );
    console.log(`✅ Full pipeline successful`);
    console.log(`   Language: ${result.language}`);
    console.log(`   Duration: ${Math.round(result.duration / 60)} minutes`);
    console.log(`   Full text (first 500 chars):`);
    console.log(`   ${result.text.slice(0, 500)}...`);
  } catch (err) {
    console.error(`❌ Full pipeline failed: ${err}`);
    process.exit(1);
  }

  console.log("\n✅ All tests passed!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});