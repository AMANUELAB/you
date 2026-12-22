# YouTube Live Chat Viewer (YouTube Data API)

Node.js + Express viewer for **public, currently-live YouTube chats**. This version removes Apify completely and uses the official YouTube Data API v3.

## Requirements
- Node.js 18+
- Google Cloud project with YouTube Data API v3 enabled
- API key restricted to YouTube Data API v3

## Run locally
1. `npm install`
2. Copy `.env.example` to `.env`
3. Add your key to `.env`:
   `YOUTUBE_API_KEY=your_google_api_key`
4. `npm start`
5. Open `http://localhost:3000`

## Render
- Root Directory: leave blank
- Build Command: `npm install`
- Start Command: `npm start`
- Environment variable: `YOUTUBE_API_KEY` = your Google API key
- Remove the old `APIFY_TOKEN` variable after deploying this version.

## GitHub layout
`server.js`, `package.json`, and the lowercase `public/` directory must be at the repository root.

## Limitations
- This starter reads public active live chats. It does not access private, members-only, or paygated streams.
- The browser polls this server using the polling interval returned by YouTube. It does not use a WebSocket.
- The `liveChatMessages.list` endpoint has quota costs. The app respects YouTube's returned polling interval; do not reduce it to an aggressive fixed interval.
- API key must remain server-side. Never put it in `public/app.js`.
