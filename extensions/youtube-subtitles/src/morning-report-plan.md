# Morning Report System Architecture

## KISS Approach: Simple, Real Data, Great Formatting

### Core Pipeline
```
Data Sources → Aggregation → Formatting → Telegram Delivery
```

### Data Sources (Real Data)
1. **YouTube Transcripts** - Newly transcribed videos from yesterday
2. **Active Memory** - Important user context and preferences  
3. **Conversations** - Recent Telegram/Discord messages
4. **Activity** - System usage and patterns

### Components

#### 1. Data Collector (`morning-report-collector.ts`)
- Collect yesterday's YouTube transcriptions
- Gather recent conversations (24h)
- Fetch Active Memory insights
- Compile activity metrics

#### 2. Report Generator (`morning-report-generator.ts`)
- Use existing `markdownToTelegramHtml()` from Telegram
- Format with sections: 🎵 Videos, 💬 Conversations, 🧠 Memory, 📊 Stats
- Chunk for Telegram length limits

#### 3. Scheduler (`morning-report-scheduler.ts`)
- Simple cron: every day at 8:00 AM
- Check for new data
- Trigger generation and delivery

#### 4. Telegram Delivery
- Use existing `send.ts` functions
- Proper HTML formatting
- Handle chunked messages

### Report Structure
```markdown
🌅 **Denní přehled** - Datum

🎵 **Nová videa** (count)
• Video Title - summary snippet
• Video Title - summary snippet

💬 **Konverzace** (count)  
• Recent discussion summary
• Important topics

🧠 **Active Memory** (count)
• Key insights
• User preferences

📊 **Statistiky**
• Videos transcribed: X
• Messages processed: Y  
• Active concepts: Z
```

### Implementation Priority
1. Data collector (YouTube transcripts first)
2. Basic report generation
3. Telegram delivery
4. Additional data sources
5. Scheduling system

### Files to Create
- `src/morning-report-collector.ts`
- `src/morning-report-generator.ts` 
- `src/morning-report-scheduler.ts`
- `src/morning-report-types.ts`

### Dependencies (All Exist)
- ✅ `../telegram/src/format.ts` - `markdownToTelegramHtml()`
- ✅ `../telegram/src/send.ts` - Message sending
- ✅ `./audio-transcription.ts` - YouTube transcripts
- ✅ Environment variables for API keys