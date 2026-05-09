import {
  describeImageWithModel,
  describeImagesWithModel,
  type MediaUnderstandingProvider,
} from "openclaw/plugin-sdk/media-understanding";

export const ollamaMediaUnderstandingProvider: MediaUnderstandingProvider = {
  id: "ollama",
  capabilities: ["image"],
  defaultModels: { image: "glm-ocr:latest" },
  autoPriority: { image: 80 },
  describeImage: describeImageWithModel,
  describeImages: describeImagesWithModel,
};
