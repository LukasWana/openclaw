/**
 * Morning Report Complete Test
 * Tests real data integration and Telegram delivery
 * Run with: bun extensions/youtube-subtitles/src/morning-report-complete-test.ts
 */

import { collectRealMorningReportData } from "./morning-report-real-data.js";
import { generateMorningReport, generateSimpleMorningReport } from "./morning-report-generator.js";
import { sendMorningReportToTelegram } from "./morning-report-telegram.js";
import { TranscriptionHistory } from "./morning-report-collector.js";

async function main() {
  console.log("🌅 Morning Report Complete Test\n");

  // Test 1: Real data collection
  console.log("--- Test 1: Real Data Collection ---");
  try {
    const realData = await collectRealMorningReportData(undefined, {
      includeVideos: true,
      includeConversations: true,
      includeMemory: true,
    });

    console.log(`✅ Real data collected:`);
    console.log(`   Videos: ${realData.videos.length}`);
    console.log(`   Conversations: ${realData.conversations.length}`);
    console.log(`   Memory insights: ${realData.memory.keyInsights.length}`);
    console.log(`   Active concepts: ${realData.memory.activeConcepts.length}`);
  } catch (error) {
    console.error(`❌ Real data collection failed: ${error}`);
  }

  // Test 2: Add test transcription to history
  console.log("\n--- Test 2: Transcription History ---");
  const history = new TranscriptionHistory();

  try {
    await history.addTranscription('jNQXAC9IVRw', {
      title: 'Me at the zoo - First YouTube Video',
      transcript: 'alright so here we are one of the elephants cool thing about these guys is that is that they have really really really long thumbs and that\'s that\'s cool and that\'s pretty much all there is to say',
      duration: 19,
      language: 'en',
    });

    console.log('✅ Test transcription added to history');
  } catch (error) {
    console.error(`❌ Failed to add transcription: ${error}`);
  }

  // Test 3: Generate real report
  console.log("\n--- Test 3: Generate Real Report ---");
  try {
    const reportData = await collectRealMorningReportData();
    const reportMarkdown = generateMorningReport(reportData);

    console.log('✅ Real report generated:');
    console.log(reportMarkdown);
  } catch (error) {
    console.error(`❌ Report generation failed: ${error}`);
  }

  // Test 4: Simple report format
  console.log("\n--- Test 4: Simple Report Format ---");
  try {
    const reportData = await collectRealMorningReportData();
    const simpleReport = generateSimpleMorningReport(reportData);

    console.log('✅ Simple report:');
    console.log(simpleReport);
  } catch (error) {
    console.error(`❌ Simple report failed: ${error}`);
  }

  // Test 5: Telegram delivery (if API token available)
  console.log("\n--- Test 5: Telegram Delivery ---");
  const telegramApiToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID;

  if (telegramApiToken && chatId) {
    try {
      const reportData = await collectRealMorningReportData();
      await sendMorningReportToTelegram(reportData, chatId, telegramApiToken, {
        simple: false,
        silent: false,
      });

      console.log('✅ Report sent to Telegram successfully');
    } catch (error) {
      console.error(`❌ Telegram delivery failed: ${error}`);
    }
  } else {
    console.log('⚠️  Telegram delivery skipped (no TELEGRAM_BOT_TOKEN or TELEGRAM_DEFAULT_CHAT_ID)');
    console.log('   Set these environment variables to test Telegram delivery:');
    console.log('   export TELEGRAM_BOT_TOKEN="your_token"');
    console.log('   export TELEGRAM_DEFAULT_CHAT_ID="your_chat_id"');
  }

  // Test 6: Statistics summary
  console.log("\n--- Test 6: Statistics Summary ---");
  try {
    const reportData = await collectRealMorningReportData();
    const stats = {
      videos: reportData.videos.length,
      conversations: reportData.conversations.length,
      totalMessages: reportData.conversations.reduce((sum, c) => sum + c.messageCount, 0),
      concepts: reportData.memory.activeConcepts.length,
      insights: reportData.memory.keyInsights.length,
    };

    console.log('✅ Daily Statistics:');
    console.log(`   📊 Videos processed: ${stats.videos}`);
    console.log(`   💬 Conversations: ${stats.conversations} (${stats.totalMessages} messages)`);
    console.log(`   🧠 Active concepts: ${stats.concepts}`);
    console.log(`   💡 Key insights: ${stats.insights}`);
  } catch (error) {
    console.error(`❌ Statistics calculation failed: ${error}`);
  }

  console.log("\n✅ Complete test finished!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
