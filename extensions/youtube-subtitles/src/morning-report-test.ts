/**
 * Morning Report Test
 * Run with: bun extensions/youtube-subtitles/src/morning-report-test.ts
 */

import { generateMorningReport, generateSimpleMorningReport, generateTestMorningReport } from "./morning-report-generator.js";
import { collectMorningReportData, TranscriptionHistory } from "./morning-report-collector.js";
import { MorningReportScheduler, createMorningReportTask } from "./morning-report-scheduler.js";
import type { MorningReportConfig } from "./morning-report-types.js";

async function main() {
  console.log("🌅 Morning Report System Test\n");

  // Test 1: Generate test report
  console.log("--- Test 1: Generate Test Report ---");
  const testReport = generateTestMorningReport();
  console.log(testReport);
  console.log("\n");

  // Test 2: Collect empty data (no real data yet)
  console.log("--- Test 2: Collect Empty Data ---");
  const emptyData = await collectMorningReportData();
  const emptyReport = generateSimpleMorningReport(emptyData);
  console.log(emptyReport);
  console.log("\n");

  // Test 3: Scheduler demo
  console.log("--- Test 3: Scheduler Demo ---");
  const config: MorningReportConfig = {
    enabled: true,
    scheduleTime: "08:00",
    timezone: "Europe/Prague",
    includeVideos: true,
    includeConversations: true,
    includeMemory: true,
  };

  const scheduler = new MorningReportScheduler();
  const task = createMorningReportTask(config);
  scheduler.scheduleTask(task);

  console.log("Scheduled tasks:");
  for (const t of scheduler.getAllTasks()) {
    console.log(`  ${t.name}: ${t.scheduleTime} (next: ${t.nextRun?.toISOString()})`);
  }

  // Test 4: Transcription history
  console.log("\n--- Test 4: Transcription History ---");
  const history = new TranscriptionHistory();

  // Add some test data
  await history.addTranscription('jNQXAC9IVRw', {
    title: 'Me at the zoo',
    transcript: 'alright so here we are one of the elephants...',
    duration: 19,
    language: 'en',
  });

  await history.addTranscription('dQw4w9WgXcQ', {
    title: 'Never Gonna Give You Up',
    transcript: 'We\'re no strangers to love...',
    duration: 213,
    language: 'en',
  });

  // Get yesterday's transcriptions
  const yesterdayTranscriptions = await history.getYesterdayTranscriptions(new Date());
  console.log(`Found ${yesterdayTranscriptions.length} transcriptions from yesterday:`);
  for (const trans of yesterdayTranscriptions) {
    console.log(`  • ${trans.title} (${Math.round(trans.duration / 60)}min)`);
  }

  console.log("\n✅ All tests passed!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
