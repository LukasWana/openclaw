---
name: openharness
description: Run OpenHarness GLM-4.6 coding agent with specialized coding tasks
argument-hint: [prompt]
---

# /openharness

Run OpenHarness with GLM-4.6 model for specialized coding tasks via Zai coding endpoint.

## Usage

- `/openharness your prompt here` — Run single coding task
- `/openharness --interactive` — Start interactive coding session

## Integration

This skill integrates OpenHarness CLI with OpenClaw:
- Uses `scripts/glm-cli.py` wrapper
- Connects to Zai coding endpoint (https://api.z.ai/api/coding/paas/v4)
- Supports GLM-4.6 model with your coding plan

## Examples

```bash
# Analyze code
/openharness "Analyze this function and suggest improvements"

# Generate code
/openharness "Create a TypeScript function for data validation"

# Interactive session
/openharness --interactive
```

## Configuration

Requires:
- `ZAI_API_KEY` in `.env` file  
- `scripts/glm-cli.py` wrapper
- GLM-4.6 configured as primary model in OpenClaw

---

## Task Execution

When prompt is provided:

1. Check if `scripts/glm-cli.py` exists
2. Load `ZAI_API_KEY` from `.env`
3. Call GLM-4.6 via OpenHarness wrapper
4. Return results to OpenClaw

When `--interactive`:

1. Start interactive GLM-4.6 session
2. Enable continuous coding workflow
3. Maintain context across multiple prompts