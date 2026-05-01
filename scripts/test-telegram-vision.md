# 🧪 Telegram Vision Debug Testing Guide

## 📋 Overview
We've added comprehensive debug logging to track vision model resolution when processing images via Telegram.

## 🔧 What Was Changed

### 1. Enhanced Vision Resolution Logging
**File:** `extensions/telegram/src/sticker-vision.runtime.ts`

Added detailed logging that tracks:
- Default model configuration from config
- Model catalog loading and entries
- Vision capability checks
- API key availability for each provider
- Auto-provider resolution
- Final model selection
- Vision API call execution

### 2. Vision Support Check Enhancement
Added logging to `resolveStickerVisionSupportRuntime()` function to show if default model supports vision.

## 🧪 How to Test

### Step 1: Verify Configuration
```bash
# Run the vision resolution test
npx tsx scripts/test-vision-resolution.ts
```

This will show:
- Current model configuration
- Available vision-capable models
- API key status
- Whether primary model supports vision

### Step 2: Restart Gateway
```bash
# Restart to load new debug code
openclaw gateway restart
```

### Step 3: Send Test Image via Telegram
1. Send an image or sticker to your Telegram bot
2. Watch the console logs for detailed vision resolution info
3. Check what model gets selected and why

## 📊 Expected Debug Output

When you send an image via Telegram, you should see detailed logs like:

```
=== VISION RESOLUTION DEBUG START ===
Image path: /path/to/image.webp
Agent ID: main
Default model from config: { provider: 'ollama', model: 'qwen3.5:4b' }
Loading model catalog...
✅ Catalog loaded, total entries: 15
Catalog entry for default model: { id: 'qwen3.5:4b', provider: 'ollama', input: [ 'text' ], reasoning: false }
Default model supports vision: false
❌ Default model does NOT support vision, falling back to auto-selection

Checking API key for provider: zai
✅ API key found for: zai
Selecting best model from provider: zai
  Found 1 vision-capable models for zai
  Default model ID for zai: glm-4.7
  ✅ Using preferred model: glm-4.7
✅ Resolved vision model: { provider: 'zai', model: 'glm-4.7' }

🎯 Using vision model: zai/glm-4.7
📸 Calling vision API with prompt: Describe this sticker image in 1-2 sentences...
✅ Vision API call successful
Result text: [description from vision model]
=== VISION RESOLUTION DEBUG END ===
```

## 🐛 Current Issues Identified

### Problem: Primary Model Lacks Vision Support
- **Current primary:** `ollama/qwen3.5:4b` (text-only)
- **Available vision models:** `zai/glm-4.7`, `ollama/qwen3-vl:4b`
- **Fallback models:** `zai/glm-4.7` (has vision), `groq/qwen-qwq-32b` (text-only)

## 🔧 Solutions

### Option 1: Change Primary Model (RECOMMENDED)
```bash
# Use GLM-4.7 for both text and vision
openclaw config set agents.defaults.model.primary zai/glm-4.7

# Or use local vision model
openclaw config set agents.defaults.model.primary ollama/qwen3-vl:4b
```

### Option 2: Analyze Debug Output
1. Send an image via Telegram
2. Check if fallback to `zai/glm-4.7` works
3. If not, identify where resolution fails from logs

### Option 3: Add API Keys
If debug shows missing API keys for vision models:
```bash
# Configure missing API keys
openclaw models auth login --provider zai --method api-key
```

## 📝 Test Results from Vision Resolution Script

```
🎯 Checking Primary Model Vision Support:
Primary: ollama/qwen3.5:4b
Model: Qwen 3.5 4B (Ollama)
Input types: text
Vision support: ❌ NO

⚠️  WARNING: Primary model does NOT support vision!
This is why Telegram image analysis fails.

🔧 Recommended Fixes:
1. Change primary model to a vision-capable model:
   openclaw config set agents.defaults.model.primary zai/glm-4.7
   openclaw config set agents.defaults.model.primary ollama/qwen3-vl:4b

2. Or ensure fallback models have vision support:
   zai/glm-4.7: ✅ GLM-4.7 (Z.ai)
   groq/qwen-qwq-32b: ❌ Qwen QwQ 32B (Groq)
```

## 🎯 Next Steps

1. **Test current setup:** Send an image via Telegram and check debug logs
2. **If fallback works:** The system will use `zai/glm-4.7` automatically
3. **If fallback fails:** Apply Option 1 to set a vision-capable primary model
4. **Verify fix:** Send another image and confirm vision analysis works

## 🔍 Debug Log Analysis

Key things to look for in the debug output:

- ✅ **"Catalog loaded"** - Model catalog is accessible
- ❌ **"Default model does NOT support vision"** - Expected with current config
- ✅ **"API key found for: zai"** - Should work for fallback
- ✅ **"Resolved vision model: { provider: 'zai', model: 'glm-4.7' }** - Fallback success
- ✅ **"Vision API call successful"** - End-to-end success

If you see **❌ "NO VISION PROVIDER AVAILABLE"**, then:
1. Check API keys are configured
2. Check vision models are in catalog
3. Verify network connectivity to vision APIs

---

**Status:** Debug logging deployed and ready for testing ✅
**Build:** Successful ✅
**Gateway:** Needs restart ✅
**Test:** Ready for Telegram image test 🧪