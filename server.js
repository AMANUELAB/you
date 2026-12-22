import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let activeLiveChatId = null;
let nextPageToken = null;
let activeVideoId = null;
let pollingIntervalMillis = 5000;
let streamEnded = false;

function extractVideoId(input) {
  try {
    const url = new URL(input);
    if (url.hostname === "youtu.be" || url.hostname.endsWith(".youtu.be")) {
      return url.pathname.split("/").filter(Boolean)[0] || null;
    }
    if (url.hostname.includes("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      const parts = url.pathname.split("/").filter(Boolean);
      if (["live", "shorts", "embed"].includes(parts[0])) return parts[1] || null;
    }
  } catch {}
  return null;
}

async function youtubeGet(endpoint, params) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    const error = new Error("YOUTUBE_API_KEY is not configured on the server. Add it in Render → Environment.");
    error.status = 500;
    throw error;
  }

  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  url.searchParams.set("key", apiKey);

  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const reason = data?.error?.errors?.[0]?.reason;
    const message = data?.error?.message || `YouTube API request failed (${response.status}).`;
    const error = new Error(reason ? `${message} (${reason})` : message);
    error.status = response.status;
    throw error;
  }
  return data;
}

app.get("/api/config", (_req, res) => {
  res.json({ configured: Boolean(process.env.YOUTUBE_API_KEY) });
});

app.post("/api/start", async (req, res) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "").trim();
    const videoId = extractVideoId(videoUrl);

    if (!videoId) {
      return res.status(400).json({ error: "Enter a valid YouTube video, live, or youtu.be URL." });
    }

    const videoData = await youtubeGet("videos", {
      part: "snippet,liveStreamingDetails",
      id: videoId
    });

    const video = videoData.items?.[0];
    if (!video) {
      return res.status(404).json({ error: "YouTube could not find this video. Check the URL and make sure the video is public." });
    }

    const liveChatId = video.liveStreamingDetails?.activeLiveChatId;
    if (!liveChatId) {
      return res.status(400).json({
        error: "This video does not currently have an active live chat. It may not be live, chat may be disabled, or the stream may have ended."
      });
    }

    activeVideoId = videoId;
    activeLiveChatId = liveChatId;
    nextPageToken = null;
    pollingIntervalMillis = 5000;
    streamEnded = false;

    res.json({
      success: true,
      message: "Connected to YouTube live chat.",
      videoId,
      title: video.snippet?.title || "YouTube Live Stream"
    });
  } catch (error) {
    console.error("Could not start YouTube chat:", error);
    res.status(error.status || 500).json({ error: error.message || "Could not connect to YouTube." });
  }
});

app.get("/api/messages", async (_req, res) => {
  if (!activeLiveChatId) {
    return res.json({ items: [], total: 0, status: "IDLE", pollingIntervalMillis });
  }
  if (streamEnded) {
    return res.json({ items: [], total: 0, status: "ENDED", pollingIntervalMillis });
  }

  try {
    const data = await youtubeGet("liveChat/messages", {
      liveChatId: activeLiveChatId,
      part: "snippet,authorDetails",
      maxResults: 200,
      pageToken: nextPageToken
    });

    nextPageToken = data.nextPageToken || nextPageToken;
    pollingIntervalMillis = Math.max(1000, Number(data.pollingIntervalMillis) || 5000);

    const items = (data.items || []).map((item) => {
      const snippet = item.snippet || {};
      const author = item.authorDetails || {};
      const type = snippet.type || "textMessageEvent";
      const displayMessage = snippet.displayMessage || snippet.textMessageDetails?.messageText || "";

      return {
        messageId: item.id,
        eventType: type,
        authorName: author.displayName || "YouTube User",
        authorPhotoUrl: author.profileImageUrl || "",
        authorBadges: [
          ...(author.isChatOwner ? ["OWNER"] : []),
          ...(author.isChatModerator ? ["MODERATOR"] : []),
          ...(author.isChatSponsor ? ["MEMBER"] : [])
        ],
        messageText: displayMessage,
        publishedAt: snippet.publishedAt,
        superChatAmount: snippet.superChatDetails?.amountDisplayString || "",
        membershipLevel: snippet.newSponsorDetails?.memberLevel || snippet.memberMilestoneChatDetails?.memberMonth || "",
        rawType: type
      };
    });

    if (data.offlineAt) streamEnded = true;

    res.json({
      items,
      total: items.length,
      status: streamEnded ? "ENDED" : "LIVE",
      pollingIntervalMillis,
      videoId: activeVideoId
    });
  } catch (error) {
    console.error("Could not retrieve YouTube chat:", error);
    if (error.status === 403 && /liveChatEnded|liveChatNotFound/i.test(error.message)) {
      streamEnded = true;
    }
    res.status(error.status || 500).json({ error: error.message || "Unable to retrieve live chat messages." });
  }
});

app.get("/api/status", (_req, res) => {
  res.json({
    status: !activeLiveChatId ? "IDLE" : streamEnded ? "ENDED" : "LIVE",
    videoId: activeVideoId,
    pollingIntervalMillis
  });
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`YouTube Live Chat Viewer running on port ${PORT}`);
});
