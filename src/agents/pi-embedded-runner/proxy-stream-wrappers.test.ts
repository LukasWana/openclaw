import { describe, it, expect, vi } from 'vitest';
import { normalizeProxyReasoningPayload, applyReasoningPatchIfSupported } from './proxy-stream-wrappers.js';
import { getOpenRouterModelCapabilities } from './openrouter-model-capabilities.js';

// Minimal mocks for capability checks
vi.mock('./openrouter-model-capabilities.js', () => ({
  getOpenRouterModelCapabilities: vi.fn(() => undefined),
}));

describe('proxy-stream-wrappers – reasoning patch gating', () => {
  it('patches reasoning when model supports reasoning', () => {
    // Arrange
    const payload: any = { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b', reasoning: {} };
    // @ts-ignore
    (getOpenRouterModelCapabilities as any).mockReturnValue({ reasoning: true });
    // Act
    normalizeProxyReasoningPayload(payload, 'high' as any);
    // Assert
    expect(payload).toHaveProperty('reasoning');
    expect((payload.reasoning as any).effort).toBeInstanceOf(Object);
  });

  it('does not patch when model does not support reasoning', () => {
    const payload: any = { model: 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b', reasoning: {} };
    // @ts-ignore
    (getOpenRouterModelCapabilities as any).mockReturnValue({ reasoning: false });
    normalizeProxyReasoningPayload(payload, 'high' as any);
    expect(payload).not.toHaveProperty('reasoning');
  });

  it('pure helper applies reasoning patch when capability true', () => {
    const payload: any = { id: 'model-1', reasoning: {} };
    applyReasoningPatchIfSupported(payload, 'high' as any, { reasoning: true });
    expect(payload).toHaveProperty('reasoning');
  });

  it('pure helper does not patch when capability is false', () => {
    const payload: any = { id: 'model-1' };
    applyReasoningPatchIfSupported(payload, 'high' as any, { reasoning: false });
    expect(payload).not.toHaveProperty('reasoning');
  });
});
