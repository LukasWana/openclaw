// Minimal isolated harness for gating reasoning patching without full runtime
function mapThinkingLevelToOpenRouterReasoningEffort(thinkingLevel) {
  if (thinkingLevel === 'off') return 'none';
  if (thinkingLevel === 'adaptive') return 'medium';
  return thinkingLevel;
}

function patchPayloadIfSupported(payload, thinkingLevel, capabilities) {
  if (!payload || typeof payload !== 'object') return payload;
  if (!thinkingLevel || thinkingLevel === 'off') return payload;
  // Only patch if capabilities indicate support
  if (!capabilities || capabilities.reasoning !== true) return payload;

  const payloadObj = payload;
  const existingReasoning = payloadObj.reasoning;
  const newEffort = mapThinkingLevelToOpenRouterReasoningEffort(thinkingLevel);
  if (existingReasoning && typeof existingReasoning === 'object' && !Array.isArray(existingReasoning)) {
    const reasoningObj = existingReasoning;
    if (!('max_tokens' in reasoningObj) && !('effort' in reasoningObj)) {
      reasoningObj.effort = newEffort;
    }
  } else if (!existingReasoning) {
    payloadObj.reasoning = { effort: newEffort };
  }
  return payloadObj;
}

function runCase(name, payloadInput, thinkingLevel, capabilities, expectHasReasoning) {
  const payload = JSON.parse(JSON.stringify(payloadInput));
  const out = patchPayloadIfSupported(payload, thinkingLevel, capabilities);
  const ok = expectHasReasoning ? out && out.reasoning && typeof out.reasoning.effort !== 'undefined' : !(out && out.reasoning);
  console.log(`[${name}] thinkingLevel=${thinkingLevel}, capReasoning=${capabilities?.reasoning} => ${ok ? 'PASS' : 'FAIL'}`);
  if (!ok) {
    console.log('  payload after patch:', JSON.stringify(out));
  }
}

// Test 1: model supports reasoning
runCase('case-1', { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b', reasoning: {} }, 'high', { reasoning: true }, true);
// Test 2: model does not support reasoning (no existing reasoning field)
runCase('case-2', { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b' }, 'high', { reasoning: false }, false);
