# 47. CORA VISUAL DESIGN SYSTEM

The CORA interface must feel like a premium futuristic AI broadcast system,
not a generic SaaS dashboard and not a cyberpunk gaming interface.

The visual direction should combine:

- Artificial intelligence
- Creative technology
- Broadcast graphics
- Digital art
- Premium event production
- Minimal futuristic interfaces
- UPSCALE's creative identity

The interface should feel sophisticated enough to be displayed on a
large conference LED screen.

---

## 47.1 DESIGN PHILOSOPHY

CORA should feel:

- Intelligent
- Premium
- Futuristic
- Creative
- Calm
- Responsive
- Technological
- Human
- Cinematic

Avoid making CORA look:

- Cartoonish
- Gamer-like
- Overly cyberpunk
- Hacker-themed
- Cheap neon
- Generic ChatGPT clone
- Generic SaaS dashboard

The design should communicate:

"An AI system built for a major creative technology event."

---

# 48. COLOR DIRECTION

Use a very dark base.

Primary background:

- Near-black
- Deep charcoal
- Very dark navy

Accent colors should be used sparingly.

Preferred accent family:

- Electric violet
- Magenta
- Cyan
- Soft blue
- Occasional white

Do NOT use every neon color simultaneously.

The interface should primarily be dark with controlled luminous accents.

Example palette:

Background:
#050507

Surface:
#0A0A10

Primary:
Electric Violet

Secondary:
Cyan

Highlight:
Soft Magenta

Text:
Near White

Muted:
Cool Gray

The exact colors should be configurable through CSS variables.

Do not hard-code colors throughout components.

---

# 49. GLOW SYSTEM

Glow should be subtle and atmospheric.

Use:

- Soft box shadows
- Radial gradients
- Background bloom
- Diffused light
- Border glow
- Gradient strokes

Avoid:

- Extremely bright neon borders
- Excessive outer glow
- Every element glowing
- Rainbow gradients everywhere

Glow should communicate hierarchy.

Important elements may glow more strongly.

---

# 50. BACKGROUND

The CORA display should have an animated ambient background.

Possible techniques:

- Aurora gradients
- Animated mesh
- Particle field
- Fine grid
- Dot field
- Soft radial gradients
- Slow moving light beams
- Subtle noise/grain

Recommended approach:

Use ONE primary animated background.

Example:

```text
Dark background
       +
Subtle animated aurora
       +
Fine technical grid
       +
Occasional particles
       +
Central CORA glow



51. CORA CENTRAL VISUAL

The main CORA interface should have a strong visual focal point.

Concept:


                  CORA

            ┌─────────────┐
            │             │
            │    LOGO     │
            │             │
            └─────────────┘

          ~~~~~~~~~~~~~~~~
        ~~~~~~~~~~~~~~~~~~~~
          AUDIO WAVEFORM

             SPEAKING



52. CORA ORB / CORE

Consider creating a central visual "core".

This can be:

Glowing circle
Abstract AI orb
Logo surrounded by energy
Radial light
Particle ring
Animated gradient sphere

The core should respond to CORA's state.

IDLE:

Subtle breathing animation.

LISTENING:

Expands slightly and becomes more responsive.

THINKING:

Rotating/rippling animation.

GENERATING:

More intense activity.

SPEAKING:

Core responds to audio amplitude.

ERROR:

Reduce glow and display warning state.

53. CORA STATES — VISUAL LANGUAGE

Each state must have a distinct visual behavior.

IDLE

Visual:

Slow breathing glow
Minimal movement
Subtle particles
Stable waveform

Text:

"ONLINE"

The system should feel alive but quiet.

LISTENING

Visual:

Central core expands
Waveform becomes responsive
Listening indicator pulses

Text:

"LISTENING"

The visual should communicate:

"CORA is paying attention."

THINKING

Visual:

Slow orbital movement
Rotating elements
Pulsing rings
Moving particles

Text:

"THINKING"

Do not use a generic loading spinner.

GENERATING

Visual:

Increased energy
Light movement
Progress-like animation
More active core

Text:

"PREPARING RESPONSE"

SPEAKING

This is the most important state.

The CORA visual should respond directly to the audio.

The waveform MUST be driven by the actual audio signal.

The central core should react to audio amplitude.

Visual intensity should increase when CORA speaks louder.

ERROR

Visual:

Reduce ambient animation
Subtle warning indicator
Do not use aggressive red flashing

Text:

"CONNECTION INTERRUPTED"

or

"RESPONSE UNAVAILABLE"

54. AUDIO-REACTIVE VISUALIZATION

The waveform is not a decorative animation.

It must react to the actual audio currently being played.

Architecture:

Audio
  ↓
Web Audio API
  ↓
AnalyserNode
  ↓
Frequency / Time Domain Data
  ↓
Visualization

The waveform should respond to:

Voice amplitude
Frequency energy
Speech rhythm

Use smoothing to prevent jitter.

55. ANIMATION PRINCIPLES

Animations should feel intentional and cinematic.

Use:

Slow transitions
Spring-based transitions
Ease-in-out
Opacity fades
Scale changes
Blur
Glow
Parallax
Particle movement
Morphing

Avoid:

Constant bouncing
Excessive spinning
Random movement
Fast flashing
UI elements flying everywhere
Excessive animation on every component

Motion should communicate system state.

56. TYPOGRAPHY

Typography should feel modern and technological.

Use a modern sans-serif.

Possible fonts:

Inter
Geist
Manrope
Space Grotesk

Use typography hierarchy.

CORA's name should be visually strong.

Status text should be smaller and technical.

Example:

CORA


CREATIVE OPERATIONS
AND RESPONSE ASSISTANT


● ONLINE

Small uppercase labels can be used for technical metadata.

57. TECHNICAL UI DETAILS

Use subtle technical elements to reinforce the AI identity.

Examples:

SYSTEM STATUS
● ONLINE


AUDIO
██████████░░ 82%


CORE
ACTIVE


VOICE
CORA-01


LATENCY
42ms

However:

Do not expose technical information simply because it looks cool.

Only display information that contributes to the experience.

58. OPERATOR DASHBOARD DESIGN

The operator interface is different from the audience display.

The operator dashboard should prioritize:

Speed
Clarity
Reliability
Visibility
Large click targets

It should still use CORA's visual language.

Recommended layout:

┌─────────────────────────────────────────────┐
│ CORA CONTROL                         ONLINE  │
├──────────────┬──────────────────────────────┤
│              │                              │
│ QUICK        │       CORA PREVIEW           │
│ RESPONSES    │                              │
│              │        [ CORE ]              │
│ [ INTRO ]    │                              │
│ [ GUEST 1 ]  │      ● SPEAKING              │
│ [ GUEST 2 ]  │                              │
│ [ NEXT ]     │      ~~~~~~~~~~~~            │
│ [ CREATE ]   │                              │
│              │                              │
├──────────────┴──────────────────────────────┤
│ LIVE AI                                     │
│                                             │
│ [ Enter question...                    ]    │
│                                             │
│ [ GENERATE ]                                │
└─────────────────────────────────────────────┘
59. COMPONENT LIBRARIES

Use component libraries strategically.

Primary functional components:

shadcn/ui

Animated visual components may be sourced from:

React Bits
Aceternity UI
Magic UI

Do not install entire libraries unnecessarily.

Prefer copying/adapting individual components where appropriate.

The final UI must feel like one coherent design system.

60. RECOMMENDED VISUAL COMPONENTS

Explore components similar to:

Background
Aurora
ColorBends
DotField
Animated Grid
Warp Background
Central visual
Animated rings
Particles
Orbital elements
Glow effects
Status
Pulsing indicator
Glowing badge
Animated status text
Transitions
Blur fade
Text reveal
Shimmer
Gradient text
Operator UI
Glass cards
Command buttons
Tabs
Dialogs
Command palette
Toasts
61. GLASSMORPHISM

Use glass effects carefully.

Preferred:

background:
rgba(255,255,255,0.03)


border:
rgba(255,255,255,0.08)


backdrop blur:
moderate


shadow:
subtle

Avoid making every component a glass card.

The display should remain visually clean.

62. RESPONSIVE DESIGN

The CORA display should be optimized primarily for:

16:9
1920×1080
Large LED screens

The operator dashboard should support:

1440px+
Laptop screens
Desktop monitors
63. PERFORMANCE

Animations must remain smooth.

Target:

60 FPS where possible.

Avoid:

Excessive DOM animation
Hundreds of simultaneously animated elements
Large unoptimized images
Heavy canvas rendering
Unnecessary React re-renders

Use CSS transforms where possible.

Use requestAnimationFrame for audio visualization.

64. VISUAL QUALITY STANDARD

The implementation should look like a polished production interface,
not a prototype.

Before considering the UI complete, review:

Spacing
Typography
Alignment
Glow intensity
Animation timing
Visual hierarchy
Contrast
Empty space
State transitions
Large-screen readability

The design should feel intentional at first glance.

65. IMPORTANT DESIGN INSTRUCTION

Do not simply create a dark page with purple gradients.

The visual identity should come from the combination of:

Typography
Motion
Audio-reactive visualization
Ambient lighting
Technical UI elements
Spatial composition
CORA's central identity
UPSCALE branding

The result should feel like a real AI installation at a major creative conference.



## And I'd give Claude one more instruction


This is important.


**Give Claude visual references.**


Don't rely entirely on words.


You can tell Claude Code:


> "Before implementing the UI, inspect these references and use them as visual inspiration, but do not copy them."


For example, you can point it toward **React Bits' Aurora/ColorBends/DotField-style backgrounds**, **Aceternity's Spotlight/Background Beams**, and **Magic UI's Warp Background/Aurora/Animated Grid Pattern**. These libraries are specifically built around the kind of animated React visuals you're describing. :contentReference[oaicite:4]{index=4}


I'd actually have Claude **browse those component catalogs before coding** and select maybe **3–5 visual primitives** rather than improvising everything.


### My preferred CORA visual combination


I'd start with:


**Background**
→ React Bits **Aurora/ColorBends**


**Technical atmosphere**
→ subtle grid/dot field


**Central CORA**
→ custom glowing orb/core


**Voice visualization**
→ our custom Web Audio waveform


**State transitions**
→ Motion


**Operator UI**
→ shadcn/ui


**Special effects**
→ 1–2 Aceternity/Magic UI effects only


That gives you something that can look **really, really good** without becoming visually noisy.


And one more thing: **CORA's display and operator dashboard should have completely different levels of UI density.** The display should feel like a cinematic installation; the operator dashboard should feel like a professional broadcast control panel. That's a distinction I'd make explicit to Claude.