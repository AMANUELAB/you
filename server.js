import express from "express";
import { ApifyClient } from "apify-client";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.APIFY_TOKEN) {
  console.warn("APIFY_TOKEN is not set. Add it to .env or your hosting provider's environment variables.");
}

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let activeDatasetId = null;
let activeRunId = null;

// Starts a scraper run. The actor's accepted input fields should be checked
// against the actor's current Apify input schema before production use.
app.post("/api/start", async (req, res) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "").trim();

    if (!videoUrl || !/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(videoUrl)) {
      return res.status(400).json({ error: "Enter a valid YouTube video URL." });
    }

    if (!process.env.APIFY_TOKEN) {
      return res.status(500).json({ error: "Apify token is not configured on the server." });
    }

    const run = await client.actor("coregent/youtube-live-chat-scraper").start({
      videoRefs: [videoUrl],
      maxTotalItems: 5000,
      includeNormalMessages: true,
      includeSuperChats: true,
      includeMembershipEvents: true,
      includeModerationEvents: true,
      stopWhenStreamEnds: true
    });

    activeDatasetId = run.defaultDatasetId;
    activeRunId = run.id;

    res.json({
      success: true,
      message: "Scraper started. Messages will appear as the actor writes them to its dataset.",
      runId: run.id
    });
  } catch (error) {
    console.error("Could not start Apify actor:", error);
    res.status(500).json({ error: error.message || "Could not start scraper." });
  }
});

// Reads only records after the browser's current offset.
app.get("/api/messages", async (req, res) => {
  try {
    if (!activeDatasetId) {
      return res.json({ items: [], total: 0 });
    }

    const parsedOffset = Number.parseInt(req.query.offset, 10);
    const offset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0;

    const result = await client.dataset(activeDatasetId).listItems({
      offset,
      limit: 100,
      clean: true
    });

    res.json({
      items: result.items || [],
      total: result.total ?? null,
      runId: activeRunId
    });
  } catch (error) {
    console.error("Could not read dataset:", error);
    res.status(500).json({ error: error.message || "Could not read chat messages." });
  }
});

app.get("/api/status", async (_req, res) => {
  try {
    if (!activeRunId) {
      return res.json({ status: "IDLE" });
    }

    const run = await client.run(activeRunId).get();
    res.json({ status: run?.status || "UNKNOWN", runId: activeRunId });
  } catch (error) {
    console.error("Could not read run status:", error);
    res.status(500).json({ error: error.message || "Could not read scraper status." });
  }
});

app.listen(PORT, () => {
  console.log(`YouTube Live Chat Viewer running at http://localhost:${PORT}`);
});
