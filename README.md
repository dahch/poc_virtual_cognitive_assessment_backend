# Virtual Cognitive Assessment - Backend

The backend engine for the Virtual Cognitive Assessment platform. It acts as the central orchestrator using a state-machine-driven architecture to manage the assessment flow and interface with Google Cloud's Speech-to-Text streaming API.

## 🏗️ Architecture & Tech Stack

- **Framework:** NestJS
- **Orchestrator:** **XState v5** serves as the "Cognitive Engine". It dictates the entire flow of the assessment, guaranteeing the frontend acts merely as a thin client responding to state changes.
- **Speech-to-Text:** Google Cloud Speech-to-Text (gRPC Streaming). The STT lifecycle is strictly managed by XState to prevent async echo conditions.
- **Transport:** `@nestjs/platform-ws` configured to accept both binary payloads (raw audio chunks) and JSON text payloads (control messages).

## 🧠 Cognitive Engine Features

- **Strict STT Lifecycle:** The Google Cloud stream is created only upon entering the `ESCUCHANDO` state and immediately destroyed upon exiting. This guarantees the microphone audio doesn't contaminate the STT service while the system's TTS is speaking (Mortal Echo prevention).
- **Clinical Rigor (W.N.O.L):** The system strictly evaluates "Words Not On List". Final transcripts from Google STT are tokenized, stripped of punctuation, and evaluated word-by-word against the target list to maintain precise clinical traceability in the machine's context memory.
- **Smart Timer Reset:** A 7-second inactivity timer is managed by XState. It resets via an external self-transition only when receiving valid audio transcripts, completely ignoring empty static or white noise.
- **Dual Mode:** Supports both voice interaction and manual interruption (`manual_finish` WebSocket control event), transitioning safely to the final session state.

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- Google Cloud Service Account with the **Speech-to-Text API** enabled.

### Environment Variables (.env)

Create a `.env` file in the root directory of this backend:

```env
# Optional: Port for the NestJS server (defaults to 3002)
PORT=3002

# Option A: Path to your Google Cloud JSON key (Ideal for Local Dev)
GOOGLE_APPLICATION_CREDENTIALS="./secrets/google-key.json"

# Option B: Stringified JSON key (Ideal for Railway / Vercel / Prod)
GOOGLE_CREDENTIALS='{"type": "service_account", "project_id": "...", ...}'
```

### Running Locally (Development)

To start the backend in watch mode:

```bash
npm install
npm run start:dev
```
*The NestJS WebSocket server will start and listen on `ws://localhost:3002`.*

### Building for Production

To compile and run the optimized production build:

```bash
npm install
npm run build
npm run start:prod
```

## 🛡️ STT Echo Condition Prevention

A core design principle of this backend is the prevention of the "Mortal Async Echo Race Condition". The backend is the absolute source of truth. When the system is speaking, the WebSocket actively drops any incoming binary audio buffers, and the Google STT stream is kept closed. Only when the client explicitly sends a `tts_finished` event does the Cognitive Engine transition to `ESCUCHANDO`, opening the STT stream and guaranteeing clean audio processing.
