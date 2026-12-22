# YouTube Live Chat Viewer

A small Node.js + Express application that starts the Apify actor
`coregent/youtube-live-chat-scraper` and displays dataset records in a browser.

## Requirements

- Node.js 18 or newer
- An Apify account and API token
- Access to the Apify actor and its required usage plan

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env`.
3. Put your Apify API token in `.env`:

   ```env
   APIFY_TOKEN=your_real_token
   PORT=3000
   ```

4. Start the server:

   ```bash
   npm start
   ```

5. Open http://localhost:3000

## Push to GitHub

Do not upload `.env` or your API token. `.gitignore` excludes `.env`.

```bash
git init
git add .
git commit -m "Initial YouTube live chat viewer"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/youtube-live-chat.git
git push -u origin main
```

## Deploy on Render

- Create a new **Web Service** and connect this GitHub repository.
- Build command: `npm install`
- Start command: `npm start`
- Add `APIFY_TOKEN` as an environment variable in Render.
- Deploy.

## Important notes

- The browser polls the backend every two seconds. This is near-real-time polling, not a WebSocket stream.
- The backend stores one active run/dataset in memory, so this starter is intended for one active stream per server instance.
- Check the Apify actor's current Input schema before deployment. This project sends the options from the example scraper request; actor input names and live-capture behavior can change.
- The app can only display fields that the actor actually returns. If your actor uses different field names or event type values, adjust `public/app.js` to match its dataset output.
- Free hosting may sleep or have usage limits. Apify actor usage is billed/limited separately from web hosting.
