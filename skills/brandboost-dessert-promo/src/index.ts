import { createDefaultDeps } from '@openclaw/plugin-sdk';
import { ImageGenerateTool } from '@openclaw/plugin-sdk/tools';

export async function run(inputs: Record<string, any>) {
  const deps = createDefaultDeps();
  
  // Construct optimized prompt for food photography + text overlay
  const prompt = `Professional food photography of ${inputs.description}, 
    displayed on rustic wooden table, natural window light, shallow depth of field. 
    Include elegant text overlay: '${inputs.description}' and 'Cena: ${inputs.price} Kč' 
    in modern Czech typography, bottom third. 
    Warm inviting colors, Instagram-ready square format, --ar 1:1`;

  // Use existing OpenClaw image generation with Qwen
  const tool = new ImageGenerateTool({
    imageGenerationModel: { provider: 'qwen', model: 'qwen-image-layered' },
    ...deps
  });

  const result = await tool.invoke({
    prompt: prompt.trim(),
    numImages: 1,
    output: inputs.output
  });

  console.log(`✅ Dessert ad generated: ${result.path}`);
  return result;
}