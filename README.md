# Gmail to WhatsApp Bridge

Agentic automation built with Next.js 16 that consumes Gmail via the Google
API and relays curated messages to WhatsApp through Twilio.

## 📋 Overview

The `web` workspace contains a Tailwind-powered interface that lets you:

- Provide OAuth credentials (client id/secret/refresh token) for a Gmail account
- Filter the inbox with Gmail search queries (e.g. `label:important newer_than:1d`)
- Dry-run the automation to preview the WhatsApp payload
- Push the message bundle to WhatsApp using Twilio's messaging API
- Optionally mark the processed Gmail threads as read

## 🚀 Getting Started

### Prerequisites

Provision the following primitives before running the app:

- Google Cloud OAuth client with Gmail API enabled and scope
  `https://www.googleapis.com/auth/gmail.modify`
- Twilio account with WhatsApp sandbox or an approved sender
- Node.js 20+, npm 10+

### Installation & Local Dev

From the repository root, run:

   ```bash
   cd web
   npm install
   cp .env.example .env.local
   ```

Update `.env.local` with your Google/Twilio credentials (or supply them per
request via the UI), then start the dev server:

   ```bash
   npm run dev
   ```

Visit `http://localhost:3000` to access the console.

## 🧱 Key Files

- `web/src/app/page.tsx` – Landing view and automation console wrapper
- `web/src/components/automation/automation-console.tsx` – Client form, dry-run
  preview, and dispatch controls
- `web/src/app/api/bridge/route.ts` – Server handler that calls Gmail + Twilio
- `web/.env.example` – Required environment variables

## 🛠️ Available Scripts

- `npm run dev` – Start Next.js with hot reloading
- `npm run build` – Production build
- `npm run start` – Launch production server
- `npm run lint` – ESLint via the Next.js config

## ⚙️ Runtime Notes

- The API route expects either request-level credentials or values defined in
  environment variables (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, etc.)
- Messages are retrieved using the Gmail REST API, decoded in UTF-8, and sent
  via Twilio's WhatsApp channel
- When "mark as read" is enabled, the handler drops the `UNREAD` label after a
  successful dispatch
