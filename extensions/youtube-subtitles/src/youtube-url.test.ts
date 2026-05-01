import { describe, expect, it } from "vitest";
import { extractVideoId, extractAllVideoIds } from "./youtube-url.js";

describe("extractVideoId", () => {
  it("extracts from standard watch URL", () => {
    expect(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("extracts from watch URL with extra params", () => {
    expect(
      extractVideoId(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s&list=PLx",
      ),
    ).toBe("dQw4w9WgXcQ");
  });

  it("extracts from youtu.be short URL", () => {
    expect(extractVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("extracts from youtu.be with params", () => {
    expect(extractVideoId("https://youtu.be/dQw4w9WgXcQ?t=42")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("extracts from embed URL", () => {
    expect(
      extractVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("extracts from shorts URL", () => {
    expect(
      extractVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("extracts from live URL", () => {
    expect(
      extractVideoId("https://www.youtube.com/live/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("extracts from mobile URL", () => {
    expect(
      extractVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("extracts from URL without https", () => {
    expect(extractVideoId("youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("extracts from URL with http", () => {
    expect(
      extractVideoId("http://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("accepts plain video ID", () => {
    expect(extractVideoId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts video ID with underscores and hyphens", () => {
    expect(extractVideoId("a_B-c1D2e3F")).toBe("a_B-c1D2e3F");
  });

  it("trims whitespace", () => {
    expect(extractVideoId("  dQw4w9WgXcQ  ")).toBe("dQw4w9WgXcQ");
  });

  it("returns null for invalid input", () => {
    expect(extractVideoId("not-a-youtube-url")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(extractVideoId("")).toBeNull();
  });

  it("returns null for random URL", () => {
    expect(extractVideoId("https://example.com/page")).toBeNull();
  });

  it("returns null for too-short ID", () => {
    expect(extractVideoId("abc")).toBeNull();
  });
});

describe("extractAllVideoIds", () => {
  it("extracts multiple IDs from text", () => {
    const text =
      "Check out https://youtu.be/dQw4w9WgXcQ and also https://www.youtube.com/watch?v=jNQXAC9IVRw";
    const ids = extractAllVideoIds(text);
    expect(ids).toContain("dQw4w9WgXcQ");
    expect(ids).toContain("jNQXAC9IVRw");
    expect(ids).toHaveLength(2);
  });

  it("deduplicates same video ID", () => {
    const text =
      "https://youtu.be/dQw4w9WgXcQ and https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const ids = extractAllVideoIds(text);
    expect(ids).toEqual(["dQw4w9WgXcQ"]);
  });

  it("returns empty for text without YouTube URLs", () => {
    expect(extractAllVideoIds("no youtube links here")).toEqual([]);
  });
});
