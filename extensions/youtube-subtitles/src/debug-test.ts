/**
 * Debug: inspect the raw caption response format from YouTube.
 */
import { extractVideoId } from "./youtube-url.js";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

async function main() {
  const videoId = extractVideoId("dQw4w9WgXcQ")!;
  const pageUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const pageResponse = await fetch(pageUrl, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept-Language": "en,cs;q=0.9",
    },
  });
  const html = await pageResponse.text();

  const captionMatch = html.match(
    /ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var|<\/script)/s,
  );
  if (!captionMatch?.[1]) {
    console.log("No ytInitialPlayerResponse found");
    return;
  }

  const response = JSON.parse(captionMatch[1]);
  const renderer = response?.captions?.playerCaptionsTracklistRenderer;
  const track = renderer?.captionTracks?.[0];
  if (!track) {
    console.log("No tracks");
    return;
  }

  const baseUrl = track.baseUrl;

  // Try different formats
  for (const fmt of ["srv3", "json3", "srv1", "srv2", "vtt", ""]) {
    const url = fmt ? `${baseUrl}&fmt=${fmt}` : baseUrl;
    console.log(`\n--- Format: ${fmt || "default"} ---`);
    const resp = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
    });
    const data = await resp.text();
    console.log(`Status: ${resp.status}, Length: ${data.length}`);
    if (data.length > 0 && data.length < 2000) {
      console.log(data);
    } else if (data.length > 0) {
      console.log(data.slice(0, 500));
    } else {
      console.log("(empty)");
    }
  }
}

main().catch(console.error);
