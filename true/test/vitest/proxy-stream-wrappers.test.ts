import { describe, it, expect, vi } from 'vitest';
import { normalizeProxyReasoningPayload, applyReasoningPatchIfSupported } from '../../../src/agents/pi-embedded-runner/proxy-stream-wrappers.js';
import { getOpenRouterModelCapabilities } from '../../../src/agents/pi-embedded-runner/openrouter-model-capabilities.js';

// Mock the capabilities lookup
vi.mock('../../../src/agents/pi-embedded-runner/openrouter-model-capabilities.js', () => ({
  getOpenRouterModelCapabilities: vi.fn(() => undefined),
}));

describe('proxy-stream-wrappers gating (isolated, harness)', () => {
  it('patches reasoning when model supports reasoning', () => {
    const payload: any = { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b', reasoning: {} };
    // @ts-ignore
    (getOpenRouterModelCapabilities as any).mockReturnValue({ reasoning: true });
    normalizeProxyReasoningPayload(payload, 'high' as any);
    expect(payload).toHaveProperty('reasoning');
  });

  it('does not patch when model does not support reasoning', () => {
    const payload: any = { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b', reasoning: {} };
    // @ts-ignore
    (getOpenRouterModelCapabilities as any).mockReturnValue({ reasoning: false });
    normalizeProxyReasoningPayload(payload, 'high' as any);
    expect(payload).not.toHaveProperty('reasoning');
  });

  it('pure helper applies reasoning patch when capability true', () => {
    const payload: any = { id: 'model-1' };
    applyReasoningPatchIfSupported(payload, 'high' as any, { reasoning: true });
    expect(payload).toHaveProperty('reasoning');
  });

  it('pure helper does not patch when capability false', () => {
    const payload: any = { id: 'model-1' };
    applyReasoningPatchIfSupported(payload, 'high' as any, { reasoning: false });
    expect(payload).not.toHaveProperty('reasoning');
  });
});
