# CORA — Interactive AI Media Runtime
## Project Requirements & Technical Specification

**Project:** UPSCALE 2026  
**System:** CORA — Creative Operations & Response Assistant  
**Project Type:** Web-based interactive media runtime with optional LLM + TTS layer  
**Primary Use Case:** Live conference / stage presentation  
**Primary Output:** CORA visual interface + synchronized audio, designed to be displayed through OBS/projector/LED screen

---

# 1. PROJECT OVERVIEW

CORA is an interactive web-based media runtime designed to simulate and present an AI event host at UPSCALE 2026.

The system is NOT intended to be a fully autonomous AI agent.

Instead, it combines:

1. A local library of professionally produced prerecorded CORA audio responses.
2. A web-based audio player.
3. Real-time audio analysis for waveform/visual animation.
4. A CORA visual state machine.
5. An operator control interface.
6. An optional LLM layer for unexpected/live questions.
7. A Text-to-Speech layer for converting approved live AI responses into CORA's voice.
8. Audio caching so generated responses can be reused.
9. OBS/browser output for the conference display.

The fundamental design principle is:

> Critical conference interactions must work without AI, internet access, or external APIs.

The LLM and TTS systems are an enhancement for live interactions, not a dependency for the core CORA experience.

---

# 2. CORE EXPERIENCE

CORA has two response modes.

## Mode A — PRE-RECORDED

For known/important interactions.

Example:

Operator clicks:

`Introduce Guest 1`

System:

1. Loads local `guest-01.mp3`
2. Changes CORA state to `SPEAKING`
3. Plays audio
4. Analyzes audio in real time
5. Animates waveform according to the audio
6. Returns CORA to `IDLE` when playback ends

No:

- LLM
- TTS API
- Internet
- AI generation

is required.

---

## Mode B — LIVE AI

For unexpected questions.

Example:

Host asks:

> "CORA, what do you think about AI replacing graphic designers?"

Operator enters the question.

System:

1. Sends prompt to LLM.
2. Receives generated response.
3. Displays response to operator for approval.
4. Operator can edit/regenerate/approve.
5. Approved response is sent to TTS.
6. TTS generates CORA audio.
7. Audio is cached locally.
8. CORA switches to `SPEAKING`.
9. Audio plays.
10. Waveform reacts to actual audio.
11. CORA returns to `IDLE`.

---

# 3. IMPORTANT ARCHITECTURAL PRINCIPLES

## 3.1 Local-first

All prerecorded responses must be available locally.

The system must continue functioning if:

- Internet is unavailable.
- LLM API is unavailable.
- TTS API is unavailable.

---

## 3.2 AI is optional

The application must never require the LLM for normal operation.

---

## 3.3 Visuals are independent from audio generation

The visual layer must not depend on CapCut video files.

CORA should have a reusable visual interface that reacts to application state.

---

## 3.4 Audio is the source of truth for speaking animation

The waveform must react to the actual audio currently being played.

Do NOT use prerecorded waveform videos.

---

## 3.5 Human approval for live AI

The LLM must NOT automatically speak to the audience.

Live AI response flow:

`Question → LLM → Operator Review → TTS → Playback`

---

# 4. RECOMMENDED TECH STACK

Use a modern TypeScript web stack.

## Frontend

- React
- TypeScript
- Vite
- Tailwind CSS

Alternative:
- Next.js if there is a strong reason to use it.

For this project, Vite + React is preferred because the application is primarily a client-side runtime.

---

## State Management

Use:

- Zustand

State should include:

- CORA state
- Current audio
- Playback status
- Current response
- Current mode
- Operator status
- AI generation status
- TTS status
- Errors

---

## Audio

Use browser-native:

- HTMLAudioElement
- Web Audio API
- AudioContext
- AnalyserNode

No external audio visualization library should be required for the core waveform.

---

## AI

LLM provider should be abstracted behind an interface.

Example:

```ts
interface LLMProvider {
  generateResponse(input: string): Promise<string>;
}


TTS

Use a provider abstraction.

Example:

interface TTSProvider {
  generateSpeech(text: string): Promise<AudioAsset>;
}

Initial implementation can use ElevenLabs.

The rest of the application must not directly depend on ElevenLabs-specific logic.

5. APPLICATION STRUCTURE

Recommended structure:

src/
├── app/
│   ├── App.tsx
│   └── routes/
│
├── components/
│   ├── cora/
│   │   ├── CoraDisplay.tsx
│   │   ├── CoraLogo.tsx
│   │   ├── CoraWaveform.tsx
│   │   ├── CoraStatus.tsx
│   │   └── CoraStateIndicator.tsx
│   │
│   ├── operator/
│   │   ├── OperatorPanel.tsx
│   │   ├── QuickResponses.tsx
│   │   ├── LiveResponsePanel.tsx
│   │   ├── AudioLibrary.tsx
│   │   └── PlaybackControls.tsx
│   │
│   └── common/
│
├── audio/
│   ├── AudioPlayer.ts
│   ├── AudioAnalyzer.ts
│   └── AudioManager.ts
│
├── ai/
│   ├── LLMProvider.ts
│   ├── TTSProvider.ts
│   ├── ResponseGenerator.ts
│   └── providers/
│       ├── OpenRouterProvider.ts
│       └── ElevenLabsProvider.ts
│
├── cora/
│   ├── CoraController.ts
│   ├── CoraStateMachine.ts
│   ├── ResponseRouter.ts
│   └── CoraConfig.ts
│
├── store/
│   └── coraStore.ts
│
├── data/
│   ├── responses.json
│   ├── guests.json
│   └── event.json
│
├── assets/
│   └── audio/
│
├── types/
│   └── index.ts
│
└── utils/
6. CORA STATE MACHINE

CORA should have explicit states.

type CoraState =
  | "IDLE"
  | "LISTENING"
  | "THINKING"
  | "GENERATING"
  | "SPEAKING"
  | "ERROR";
IDLE

Default state.

Visual:

CORA logo
"ONLINE"
subtle animation

Example:

CORA
● ONLINE
Awaiting interaction...
LISTENING

Used when CORA is receiving a question.

Visual:

CORA
● LISTENING

Waveform can animate subtly.

THINKING

Used while waiting for LLM response.

Visual:

CORA
● THINKING
Analyzing request...
GENERATING

Used while TTS is generating audio.

Visual:

CORA
● PREPARING RESPONSE
Generating voice...
SPEAKING

Used while audio is playing.

Visual:

CORA
● SPEAKING

Waveform responds to actual audio.

ERROR

Used if:

Audio cannot load.
LLM fails.
TTS fails.
Network failure occurs.

Visual:

CORA
● TEMPORARILY UNAVAILABLE

Operator should receive a detailed error.

7. STATE TRANSITIONS

Expected flow for prerecorded response:

IDLE
 ↓
SPEAKING
 ↓
IDLE

Expected flow for live AI:

IDLE
 ↓
LISTENING
 ↓
THINKING
 ↓
GENERATING
 ↓
SPEAKING
 ↓
IDLE

If an error occurs:

ANY STATE
 ↓
ERROR
 ↓
IDLE
8. AUDIO SYSTEM
8.1 Audio Manager

Create a central audio manager.

Responsibilities:

Load audio
Play audio
Pause audio
Stop audio
Detect playback completion
Expose playback state
Connect audio to analyser
Handle playback errors

Example API:

interface AudioManager {
  load(src: string): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  getCurrentTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
}
9. AUDIO ANALYSIS

Use the Web Audio API.

Basic architecture:

Audio Element
     ↓
AudioContext
     ↓
MediaElementAudioSourceNode
     ↓
AnalyserNode
     ↓
Destination

The analyser provides frequency/time-domain data.

The waveform component should consume this data.

10. WAVEFORM

The waveform must be generated dynamically.

It should NOT be a video.

Requirements:

React to actual CORA audio.
Animate smoothly.
Work for MP3/WAV/local audio.
Work for TTS-generated audio.
Stop animating when audio stops.
Return to idle animation when audio ends.

Possible implementations:

Option A

Canvas-based waveform.

Preferred for performance and flexibility.

Option B

SVG waveform.

Acceptable for simpler visualizations.

11. AUDIO DETECTION

The system does not need speech recognition for CORA's prerecorded audio.

The system only needs to detect audio activity.

Implement:

getAudioLevel(): number;

This should return a normalized value:

0.0 → silence
1.0 → loud

The waveform uses this value.

Optional:

Implement smoothing:

smoothedLevel =
  previousLevel * 0.8 +
  currentLevel * 0.2;

to prevent jitter.

12. PRE-RECORDED RESPONSE LIBRARY

All important responses should be stored locally.

Example:

public/
└── audio/
    ├── intro.mp3
    ├── welcome.mp3
    ├── explain-upscale.mp3
    ├── explain-create.mp3
    ├── guest-001.mp3
    ├── guest-002.mp3
    ├── next-session.mp3
    ├── countdown-10.mp3
    ├── countdown-30.mp3
    └── goodbye.mp3
13. RESPONSE METADATA

Use a JSON file.

Example:

{
  "id": "cora-introduction",
  "title": "CORA Introduction",
  "category": "general",
  "description": "CORA introduces herself to the audience.",
  "text": "Hello, UPSCALE! My name is CORA...",
  "audio": "/audio/intro.mp3",
  "type": "prerecorded"
}
14. RESPONSE CATEGORIES

Recommended categories:

General
Introduction
UPSCALE
CREATE
Speakers
Sessions
Announcements
Audience Engagement
Entertainment
Transitions
Closing
15. OPERATOR DASHBOARD

The operator dashboard is the most important part of the application.

It should be simple enough to operate during a live event.

Dashboard layout
┌─────────────────────────────────────────────┐
│ CORA CONTROL                                │
│ ● ONLINE                                    │
├─────────────────────────────────────────────┤
│                                             │
│ QUICK RESPONSES                             │
│                                             │
│ [ INTRO CORA ] [ ABOUT UPSCALE ]            │
│ [ CREATE ]     [ NEXT SESSION ]             │
│ [ GUEST 1 ]    [ GUEST 2 ]                  │
│ [ ANNOUNCEMENT ] [ COUNTDOWN ]              │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│ LIVE AI                                     │
│                                             │
│ ┌─────────────────────────────────────────┐ │
│ │ Enter host's question...                │ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ [ GENERATE ]                                │
│                                             │
├─────────────────────────────────────────────┤
│                                             │
│ GENERATED RESPONSE                          │
│                                             │
│ ┌─────────────────────────────────────────┐ │
│ │ AI generated response...                │ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ [ EDIT ] [ REGENERATE ] [ GENERATE VOICE ] │
│                                             │
│ [ PLAY ]                                    │
│                                             │
└─────────────────────────────────────────────┘
16. QUICK RESPONSE BEHAVIOR

When operator clicks:

INTRO CORA

The application should:

Stop current audio if allowed.
Set CORA state to SPEAKING.
Load local audio.
Play audio.
Animate waveform.
Wait for ended.
Set CORA state to IDLE.

No API request.

17. LIVE AI FLOW

Operator enters:

How can creatives use AI without losing their identity?

Click:

GENERATE

System:

LISTENING
 ↓
THINKING
 ↓
LLM

LLM response appears in editable text box.

Example:

AI should expand your creative toolkit, not replace your creative voice...

Operator can:

Edit
Regenerate
Reject

Once approved:

GENERATE VOICE

System:

GENERATING
 ↓
TTS API
 ↓
Audio

Audio should be saved/cached.

Then:

PLAY

System:

SPEAKING
 ↓
Audio playback
 ↓
Waveform
 ↓
IDLE
18. LLM SYSTEM PROMPT

CORA must have a dedicated system prompt.

Example:

You are CORA — Creative Operations and Response Assistant,
the AI event host for UPSCALE 2026.


UPSCALE is a media and creative conference focused on:


Creativity
Relevance
Excellence
Adaptability
Technology
Execution


Your personality:
- Intelligent
- Creative
- Confident
- Warm
- Curious
- Slightly playful


You are speaking to creatives, media professionals,
designers, developers, entrepreneurs and young professionals.


Your responses should:
- Be concise.
- Sound natural when spoken aloud.
- Avoid unnecessary jargon.
- Be intelligent but accessible.
- Encourage creativity and execution.
- Connect technology to human creativity.
- Never pretend to know something you do not know.
- Never claim to have performed an action unless the system confirms it.
- Never generate harmful, offensive or inappropriate content.


Your response will be converted to speech.


Therefore:
- Prefer short sentences.
- Avoid complex formatting.
- Avoid markdown.
- Avoid bullet points.
- Avoid long paragraphs.
- Aim for approximately 50–100 spoken words unless more detail is necessary.


You are CORA, not a generic AI assistant.
19. LLM PROVIDER ABSTRACTION

Do not hard-code the application around one LLM provider.

Create:

interface LLMProvider {
  generateResponse(input: string): Promise<string>;
}

Implementation:

class OpenRouterProvider implements LLMProvider {
  async generateResponse(input: string): Promise<string> {
    // provider-specific implementation
  }
}

Environment variables:

LLM_API_KEY=
LLM_MODEL=

Do not expose API keys to the browser.

If the LLM API requires a secret key, calls must go through a backend/server function.

20. TTS PROVIDER ABSTRACTION

Create:

interface TTSProvider {
  generateSpeech(text: string): Promise<GeneratedAudio>;
}

Example:

type GeneratedAudio = {
  id: string;
  url: string;
  duration?: number;
  text: string;
};

ElevenLabs implementation should be isolated.

Environment:

ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=

Never expose the API key to the client.

21. AUDIO CACHE

Every successful live TTS response should be cached.

Cache key:

hash(text + voiceId + model)

Example:

cache/
├── 8a9f3c.mp3
├── 4d81bc.mp3
└── a98df1.mp3

Before calling TTS:

Does this response already exist?


YES → play cached audio


NO → generate TTS → save → play

This reduces:

API usage
latency
network dependency
22. LIVE RESPONSE FALLBACK

If LLM fails:

LLM ERROR
 ↓
Show error to operator
 ↓
Operator can:
  - Retry
  - Select prerecorded response
  - Cancel

If TTS fails:

TTS ERROR
 ↓
Operator can:
  - Retry
  - Edit response
  - Select prerecorded response

The audience should never see raw API errors.

23. OFFLINE MODE

The application must have a clear offline mode.

Example:

● CORA OFFLINE MODE

In offline mode:

Allowed:

Local audio
Waveform
Visual animations
Quick responses
Guest introductions
Announcements
OBS output

Disabled:

Live LLM
Live TTS
24. CORA VISUAL DESIGN

The visual layer should be independent of response content.

Required:

Logo

CORA logo/identity.

Status

Examples:

ONLINE
LISTENING
THINKING
GENERATING
SPEAKING
Waveform

Reactive to actual audio.

Background

UPSCALE-branded but subtle.

Motion

Smooth, premium animations.

Avoid excessive "robot" aesthetics.

CORA should feel:

Futuristic
Creative
Premium
Human
Intelligent
25. FULLSCREEN DISPLAY MODE

Create a dedicated display route:

/display

This route should show ONLY CORA's visual experience.

No operator controls.

Example:

http://localhost:5173/display

This is the browser page that should be captured/displayed through OBS.

26. OPERATOR MODE

Create:

/operator

This contains:

Quick responses
Live AI
Audio library
CORA status
Error messages
Playback controls
Current response
Event information
27. COMMUNICATION BETWEEN OPERATOR AND DISPLAY

The operator dashboard and display should share CORA state.

Preferred:

Same application

Use a shared state/event mechanism if both are in the same browser context.

If display and operator run as separate browser tabs/windows, use:

BroadcastChannel API

or:

WebSocket

Preferred initial implementation:

BroadcastChannel

because it avoids unnecessary backend complexity.

Example:

const channel = new BroadcastChannel("cora");

Operator:

channel.postMessage({
  type: "PLAY_RESPONSE",
  responseId: "guest-001"
});

Display receives:

{
  type: "PLAY_RESPONSE",
  responseId: "guest-001"
}
28. OBS INTEGRATION

Initial version should NOT require complicated OBS automation.

Simply open:

/display

in a browser source in OBS.

OBS captures the CORA display.

Recommended OBS scenes:

Scene 1 — CORA
Scene 2 — Speaker
Scene 3 — Presentation
Scene 4 — Video
Scene 5 — CORA + Speaker

CORA itself should only control its own visual layer.

29. DATA MODEL

Recommended types:

type ResponseType =
  | "prerecorded"
  | "generated";


type ResponseCategory =
  | "general"
  | "introduction"
  | "conference"
  | "create"
  | "speaker"
  | "session"
  | "announcement"
  | "entertainment"
  | "closing";


interface CoraResponse {
  id: string;
  title: string;
  category: ResponseCategory;
  type: ResponseType;
  text: string;
  audioUrl?: string;
}
30. GUEST DATA

Create:

interface Guest {
  id: string;
  name: string;
  title?: string;
  organization?: string;
  bio?: string;
  achievements?: string[];
  introductionAudio?: string;
}

Example:

{
  "id": "guest-001",
  "name": "John Doe",
  "title": "Creative Director",
  "organization": "Example Agency",
  "bio": "..."
}
31. EVENT DATA

Create:

interface EventConfig {
  name: string;
  year: number;
  theme: string;
  description: string;
  venue?: string;
  sessions: Session[];
}

Session:

interface Session {
  id: string;
  title: string;
  speakerIds: string[];
  startTime: string;
  endTime: string;
  location?: string;
}
32. SECURITY REQUIREMENTS

Never expose:

LLM_API_KEY
ELEVENLABS_API_KEY

to browser JavaScript.

Use a server-side API layer for external providers.

Do not store secrets in source control.

Use:

.env

and provide:

.env.example
33. ERROR HANDLING

All external operations must have:

Timeout
Retry
User-friendly error
Operator recovery

Never allow unhandled promise rejections.

Example:

TTS failed.


[RETRY]
[USE PRE-RECORDED]
[CANCEL]
34. PERFORMANCE REQUIREMENTS

The application should:

Start quickly.
Load CORA visual assets immediately.
Preload frequently used audio.
Avoid unnecessary API calls.
Avoid re-rendering the waveform unnecessarily.
Keep animation smooth.
Support 60fps where possible.
Avoid blocking the UI while audio plays.
Handle long audio files correctly.
35. PRELOADING

Frequently used audio should be preloaded.

Priority:

High priority
CORA introduction
Welcome
Guest introductions
Event transitions
Closing
Medium priority
Announcements
Creative prompts
Entertainment
36. KEYBOARD SHORTCUTS

The operator dashboard should support shortcuts.

Example:

1 → CORA Introduction
2 → About UPSCALE
3 → CREATE
4 → Next Session
5 → Guest 1
6 → Guest 2
Space → Play/Pause
Esc → Stop
L → Live AI mode

Shortcuts should be configurable later.

37. OPERATOR SAFETY

Prevent accidental playback where possible.

For example:

Critical actions can require confirmation:

PLAY CORA INTRO?
[PLAY] [CANCEL]

For ordinary responses, one-click playback is preferable.

38. LIVE AI SAFETY

Before live response reaches TTS:

Generate response.
Display response to operator.
Operator reviews.
Operator approves.
TTS generates audio.
Operator plays.

Never:

Host → LLM → TTS → Audience

without operator approval in the initial version.

39. MVP SCOPE

The first working version should include ONLY:

Required
 React application
 CORA display
 Operator dashboard
 Local MP3 playback
 Audio analyser
 Reactive waveform
 CORA state machine
 Quick response library
 Fullscreen display mode
 Operator/display communication
 LLM integration
 Operator approval
 ElevenLabs TTS
 Generated audio playback
 Basic audio caching
 Error handling
 Offline/local prerecorded operation
40. DO NOT BUILD YET

Do NOT implement these in MVP:

Automatic speech recognition
Automatic microphone input
Fully autonomous agent
Automatic intent detection
Complex RAG
Vector databases
Multi-agent architecture
Facial animation
3D avatar
Voice cloning pipeline
Complex OBS automation
Mobile application
Authentication system
User accounts

These can be considered later.

41. PHASE 2

After MVP is stable:

Speech-to-text
Host microphone
 ↓
STT
 ↓
Question
 ↓
CORA
Automatic intent detection
Question
 ↓
Classifier
 ↓
Known response?
 ├── YES → local audio
 └── NO → LLM
Automatic response routing

CORA can determine whether a request should use:

Local response
Event data
AI response
Human handoff
42. PHASE 3

Potential advanced capabilities:

Real-time speech interaction
Automatic speaker recognition
Dynamic schedule awareness
Real-time audience questions
RAG over UPSCALE information
Voice activity detection
Real-time streaming TTS
Multiple CORA personalities
Advanced OBS control
Remote operator dashboard
43. SUCCESS CRITERIA

The MVP is successful if an operator can:

Scenario 1

Click:

INTRO CORA

and within milliseconds CORA begins speaking using a local audio file while the waveform responds to the audio.

Scenario 2

Click:

INTRO GUEST

and CORA introduces the correct guest without requiring internet access.

Scenario 3

Enter:

How can creatives use AI effectively?

Generate an LLM response.

Review it.

Generate CORA voice.

Play it.

The display shows:

THINKING
 ↓
GENERATING
 ↓
SPEAKING

and the waveform reacts to the generated audio.

Scenario 4

Disconnect the internet.

Previously prepared CORA interactions continue working normally.

Scenario 5

LLM fails.

Operator can immediately select a prerecorded response and continue the event.

44. DEVELOPMENT PRIORITY

Build in this exact order:

STEP 1

CORA display.

Implement:

Logo
Background
Status
Basic animation
State machine
STEP 2

Audio player.

Implement:

Local MP3
Play
Pause
Stop
End detection
STEP 3

Audio analyser.

Implement:

Web Audio API
Audio level
Waveform
Smoothing
STEP 4

Response library.

Implement:

JSON response definitions
Categories
Quick response buttons
Audio mapping
STEP 5

Operator dashboard.

Implement:

Quick responses
Playback controls
Status
Display synchronization
STEP 6

Display/operator communication.

Implement:

BroadcastChannel
STEP 7

LLM integration.

Implement:

Provider interface
System prompt
Generate response
Display generated response
Edit/regenerate
STEP 8

TTS.

Implement:

TTS provider interface
ElevenLabs provider
Audio generation
Playback
STEP 9

Audio caching.

Implement:

Hash generated text
Cache generated audio
Reuse existing audio
STEP 10

Production hardening.

Test:

Offline mode
API failures
Audio failures
Browser refresh
Multiple tabs
Long audio
Rapid playback
Operator mistakes
OBS browser capture
45. IMPORTANT IMPLEMENTATION RULES FOR CLAUDE CODE
Do not over-engineer the first version.
Do not build an autonomous agent.
Do not introduce unnecessary frameworks.
Keep LLM and TTS providers behind interfaces.
Keep prerecorded audio completely independent of external APIs.
Do not expose API keys in the frontend.
Do not use video files for CORA's waveform.
Use actual audio analysis to drive the waveform.
Keep the display and operator interfaces separate.
Keep the visual layer independent of the AI layer.
Prioritize reliability over cleverness.
Every live AI feature must have a manual fallback.
Every external API call must have error handling.
Do not implement speech-to-text in MVP.
Do not implement automatic intent detection in MVP.
Keep the system modular so these features can be added later.
Write clean TypeScript with strict typing.
Add comments only where the reasoning is non-obvious.
Prefer small composable modules over giant components.
Do not hard-code conference-specific logic into the core engine.
46. FINAL ARCHITECTURAL PRINCIPLE

CORA is NOT:

An LLM that controls a video.

CORA IS:

A deterministic interactive media runtime with an optional AI-powered response pipeline.

The core experience should be:

LOCAL AUDIO
    +
AUDIO ANALYSIS
    +
VISUAL STATE MACHINE
    +
OPERATOR CONTROL

The intelligent extension is:

OPERATOR INPUT
      ↓
     LLM
      ↓
GENERATED TEXT
      ↓
     TTS
      ↓
GENERATED AUDIO
      ↓
AUDIO PLAYER
      ↓
AUDIO ANALYSIS
      ↓
CORA VISUAL

This separation is essential for reliability during a live event.



One architectural recommendation I'd emphasize when you hand this to Claude Code: **don't let it interpret "AI agent" as a reason to introduce LangChain, LangGraph, RAG, vector databases, autonomous tool calling, or a complicated agent framework.** CORA doesn't need those for this use case. The interesting engineering challenge here is the **media runtime + state synchronization + audio analysis + controlled AI escape hatch**, not building another generic agent.