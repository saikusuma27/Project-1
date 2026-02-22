# Replit Agent Guide

## Overview

This is a **Real-Time Translation and Pronunciation Assistance System** for low-resource Indian tribal languages. The application allows users to speak or type in a tribal language, which gets transcribed, translated into English and Telugu, and evaluated for pronunciation quality. The system produces both text translations and audio (text-to-speech) output in the target languages.

Core features:
- **Speech-to-Text**: Record audio via browser microphone, send to server for transcription
- **Text Translation**: Translate source text into English and Telugu using an LLM
- **Pronunciation Evaluation**: Score pronunciation quality (0-100) with constructive feedback
- **Text-to-Speech**: Generate audio playback of translations in English and Telugu
- **Translation History**: Persist and display past translations from the database

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (React + Vite)
- **Framework**: React with TypeScript, bundled by Vite
- **Routing**: `wouter` for lightweight client-side routing (single page at `/`)
- **State Management**: `@tanstack/react-query` for server state (fetching, caching, mutations)
- **UI Components**: shadcn/ui component library (new-york style) built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming (dark theme by default with cyan/purple accents)
- **Animations**: Framer Motion for smooth transitions on translation results
- **Fonts**: Outfit (display) and Inter (sans) loaded from Google Fonts
- **Path aliases**: `@/` maps to `client/src/`, `@shared/` maps to `shared/`

### Backend (Express + Node.js)
- **Framework**: Express 5 running on Node.js with TypeScript (via `tsx`)
- **API Design**: REST endpoints defined in `shared/routes.ts` using Zod schemas for input/output validation
- **Key Endpoints**:
  - `POST /api/process-audio` — accepts base64-encoded audio, returns translations + pronunciation score + audio responses
  - `POST /api/process-text` — accepts text input, returns translations + audio responses
  - `GET /api/translations` — returns translation history from database
- **Audio Processing**: Uses OpenAI API (via Replit AI Integrations) for speech-to-text, text-to-speech, and LLM-based translation/pronunciation evaluation
- **Audio Format Handling**: Server-side detection and conversion of audio formats (WebM, WAV, MP3, MP4, OGG) using ffmpeg

### Shared Layer (`shared/`)
- **Schema** (`shared/schema.ts`): Drizzle ORM table definitions and Zod validation schemas
- **Routes** (`shared/routes.ts`): API contract definitions with Zod schemas for type-safe request/response handling
- **Models** (`shared/models/chat.ts`): Additional schema for conversations and messages (chat functionality)

### Database
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Database**: PostgreSQL (connection via `DATABASE_URL` environment variable)
- **Schema Push**: Use `npm run db:push` (runs `drizzle-kit push`) to sync schema to database
- **Tables**:
  - `translations` — stores source text, English/Telugu translations, pronunciation score/feedback, timestamp
  - `conversations` and `messages` — for chat/conversation history (used by Replit integrations)

### Replit Integrations (`server/replit_integrations/` and `client/replit_integrations/`)
- **Audio** (server): OpenAI-based speech-to-text, text-to-speech, voice chat with streaming support
- **Audio** (client): React hooks for voice recording (`useVoiceRecorder`), audio playback (`useAudioPlayback`), and voice streaming (`useVoiceStream`)
- **Chat**: Conversation storage and routes for chat-style interactions
- **Batch**: Batch processing utilities with rate limiting and retries for LLM calls
- **Image**: Image generation and editing via OpenAI's image models

### Build System
- **Development**: `npm run dev` runs the server with `tsx` (TypeScript execution)
- **Production Build**: `npm run build` runs a custom build script (`script/build.ts`) that:
  1. Builds the client with Vite (outputs to `dist/public/`)
  2. Bundles the server with esbuild (outputs to `dist/index.cjs`)
- **Production Start**: `npm start` runs the built server from `dist/index.cjs`
- **Dev Server**: Vite dev server runs as middleware in Express during development, with HMR support

## External Dependencies

### Required Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (required, app crashes without it)
- `AI_INTEGRATIONS_OPENAI_API_KEY` — OpenAI API key for STT, TTS, and LLM features
- `AI_INTEGRATIONS_OPENAI_BASE_URL` — Base URL for OpenAI API (Replit AI proxy)

### Third-Party Services
- **OpenAI API** (via Replit AI Integrations): Powers speech-to-text (Whisper), text-to-speech, LLM translation and pronunciation evaluation, and image generation
- **PostgreSQL**: Primary data store for translations and chat history
- **ffmpeg**: Required on the system for audio format conversion (WebM/MP4 → WAV)

### Key NPM Packages
- `drizzle-orm` + `drizzle-kit` + `drizzle-zod`: Database ORM, migrations, and schema-to-Zod conversion
- `openai`: OpenAI SDK for AI features
- `express`: HTTP server framework
- `@tanstack/react-query`: Client-side data fetching and caching
- `framer-motion`: Animation library for UI transitions
- `wouter`: Lightweight client-side router
- `zod`: Schema validation throughout the stack
- `connect-pg-simple`: PostgreSQL session store (available but sessions not prominently used)
- `lucide-react`: Icon library
- shadcn/ui ecosystem: Radix UI primitives, `class-variance-authority`, `clsx`, `tailwind-merge`