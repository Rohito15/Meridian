# Meridian

A semester organizer and study studio built with React, Vite, Tailwind CSS, Express, Firebase (Auth + Firestore), and Gemini.

## Features

- Organize semesters, courses, tasks, deadlines, weekly timetable, and exam calendar
- Track planned study hours vs. actual study time with Pomodoro timer & logs
- Group Class Notes under collapsible course sections
- Upload PDFs directly in Class Notes to study with Gemini, save key points to notes, and generate editable flashcards
- Cloud sync with Google Sign-In and Firebase Firestore
- Light and dark mode support

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the dev server (runs Express + Vite on port 3000):
   ```bash
   npm run dev
   ```

## Deploying to Vercel

This repo includes `vercel.json` and `api/index.ts` so both the frontend and `/api/*` routes deploy together.

1. Import your GitHub repository in Vercel.
2. Add Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY` — your Gemini API key
   - `GEMINI_MODEL` *(optional)* — override the model name if your key requires a specific public model ID
3. After your first deploy, add your Vercel domain (e.g. `your-app.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works.

### Note about PDF uploads on Vercel

Vercel serverless functions enforce a **4.5 MB request body limit**, so PDFs larger than ~3 MB cannot be sent directly through a Vercel function payload. If you regularly study with larger lecture PDFs (up to 15 MB), consider hosting the Node server on a platform without a 4.5 MB payload cap (such as Google Cloud Run, Render, or Railway) using `npm run build` and `npm run start`.
