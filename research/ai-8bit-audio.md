# Research: getting quality AI-generated 8-bit audio

Ticket: #4 (map #1). Researched 2026-11-27 against primary sources. These are facts for the audio-direction decision. They are not the decision itself.

## Question

What are the current approaches and tools for AI-generated chiptune/8-bit music and SFX in a browser game? The ticket covers looping music, SFX (splash, crunch, steam whistle, animals), hybrid AI plus procedural/tracker workflows, web output formats, file size, and the licensing of outputs.

## 1. Hosted AI generators

### Suno (text-to-music)

- **Free/Basic tiers:** output is for "personal, non-commercial purposes" only, and the Terms assign no ownership. ([Suno Terms](https://suno.com/terms))
- **Pro/Premier tiers:** Suno assigns you its rights in Output, but makes "no representation or warranty" that copyright vests. Commercial use is allowed only for Output from a permitted download, and those rights are perpetual even if you cancel later. ([Suno Terms](https://suno.com/terms))
- **Remixes:** jointly owned and non-commercial on every tier. You must not strip Suno's watermark or metadata to misrepresent provenance. ([Suno Terms](https://suno.com/terms))
- **Pricing:** Pro is about $8–10/mo with 20 downloads/mo. Premier is about $24–30/mo with 60 downloads/mo. The Free tier has no downloads and no commercial rights. ([Suno pricing](https://suno.com/pricing))
- **Note:** the game is free and non-monetized, but it is public as a portfolio piece. Whether that counts as "non-commercial" is a judgment call the Terms don't settle. A paid month removes the question.

### ElevenLabs (SFX and Music)

- **Sound Effects:**
  - Each generation is 0.1–30 s.
  - It has a looping mode built for seamless repeats ("no audible start or end point").
  - Output is MP3 for every effect, plus 48 kHz WAV for non-looping effects.
  - SFX v3 (`eleven_text_to_sound_v3`) handles vocal and musical sounds better. The v2 model is deprecated and will be removed 2027-03-01.
  - It can also make drum loops, bass lines and melodic samples.
  - Source: [ElevenLabs SFX docs](https://elevenlabs.io/docs/capabilities/sound-effects)
- **Eleven Music:**
  - Tracks run 3 s–5 min, vocal or instrumental-only.
  - Output is MP3 (44.1 kHz, 128–192 kbps) or WAV.
  - The docs describe it as "cleared for nearly all commercial uses" including games.
  - The Music API is for paid plans only. Music v1 is deprecated and will be removed 2027-01-31; v2.5 is recommended.
  - Source: [ElevenLabs Music docs](https://elevenlabs.io/docs/capabilities/music)
- **Licensing:**
  - You "retain all rights in and to your Output", and ElevenLabs gets a broad license to use Content to run and improve the Services.
  - Free plan: non-commercial use only, with a personal email.
  - Paid plans: commercial use allowed.
  - Source: [ElevenLabs Terms](https://elevenlabs.io/terms-of-use)
- **Pricing:**
  - Free: 10k credits/mo, with no commercial license listed.
  - Starter: $6/mo, 30k credits, and the commercial license starts at this tier.
  - SFX with a set duration cost 40 credits/s.
  - Sources: [ElevenLabs pricing](https://elevenlabs.io/pricing), [SFX docs](https://elevenlabs.io/docs/capabilities/sound-effects)

## 2. Open-weight models (self-hosted)

### Stable Audio Open 1.0

- **Output:** up to 47 s of stereo audio at 44.1 kHz.
- **Training data:** about 486k CC0, CC BY and CC Sampling+ recordings, mostly from Freesound.
- **Strengths:** the model card says it is "better at sound effects and field recordings than at music". It cannot make realistic vocals.
- **Licence:** Stability AI Community License.
- Source: [model card](https://huggingface.co/stabilityai/stable-audio-open-1.0)
- **Community License terms:**
  - Free for anyone under $1M annual revenue.
  - "You own outputs generated from the Core Models."
  - Source: [Stability license](https://stability.ai/license)
- **Caveat:** the license page lists "Stable Audio 3.0" by name but doesn't name Open 1.0. The model card points to that page for commercial terms.

### Meta AudioCraft (MusicGen / AudioGen)

- The code is MIT.
- The model weights are **CC-BY-NC 4.0**, which means non-commercial use only. ([audiocraft repo](https://github.com/facebookresearch/audiocraft))

## 3. Procedural and tracker tools (non-AI or hybrid)

These tools make *authentic* chip timbres, meaning square, pulse, triangle and noise waves, rather than a model's approximation of them.

- **jsfxr:**
  - A JS port of sfxr, licensed under the Unlicense.
  - Built-in presets include pickupCoin, laserShoot, explosion, powerUp, hitHurt, jump, blipSelect, synth, tone, click and random. Sounds can be mutated.
  - It can generate sounds at runtime with Web Audio, or export WAV (44.1 kHz).
  - A sound can be stored as JSON or as a short base58 string, so it ships as a few bytes of text instead of an audio file.
  - Source: [jsfxr](https://github.com/chr15m/jsfxr)
- **ZzFX:**
  - An MIT-licensed SFX synth that is "less than 1 kilobyte" compressed.
  - Each sound is a parameter array (about 20 parameters) rendered at runtime. A designer app can save sounds as WAV.
  - The companion ZzFXM player and song format handle tiny procedural music.
  - Source: [ZzFX](https://github.com/KilledByAPixel/ZzFX)
- **BeepBox:**
  - A free browser tool for sketching instrumental music. The synth code is MIT and can be embedded in JS projects.
  - BeepBox claims no ownership of songs made with it.
  - Source: [beepbox.co](https://www.beepbox.co/)
- **Furnace:**
  - A GPL chiptune tracker for Windows, macOS and Linux.
  - It emulates real chips such as the NES with expansions, Game Boy, SID and AY-3-8910.
  - It exports audio for the whole song or per chip/channel, and also exports VGM.
  - Source: [Furnace](https://github.com/tildearrow/furnace)
- **Hybrid workflow:** none of these sources prescribe one. The parts that fit together are:
  - AI text-to-music to sketch melodies and moods.
  - Re-voicing in a tracker (BeepBox or Furnace) for true chip timbre and clean loop points.
  - jsfxr/ZzFX for gameplay SFX such as crunch, hit and pickup.
  - AI SFX (ElevenLabs, Stable Audio Open) for sounds the presets can't do, such as the steam whistle, hippo grunts, birds or splash. These can be bit-crushed afterwards.

## 4. Copyright status of AI outputs (US)

- **Prompts:** the US Copyright Office concluded that "prompts alone do not provide sufficient human control" to make the user the author of AI output. ([Part 2 Copyrightability Report, Jan 2025](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf))
- **What can be protected:** human creative arrangements or modifications of the output, and human-authored material that is perceptible in it. ([Part 2 Copyrightability Report](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf))
- **Reaffirmed:** the Register said the same in Senate testimony in May 2026. ([testimony](https://copyright.gov/laws/hearings/Testimony-Register-Shira-Perlmutter-May-12-2026-Hearing-Senate-Judiciary-IP-Subcommittee.pdf))
- **Implication:**
  - Raw AI audio may be usable under the tool's ToS but not ownable as copyright.
  - Arranging or re-voicing it in a tracker adds a human-authored layer.
  - jsfxr/ZzFX/BeepBox output is ordinary tool output that the project owns.

## 5. Web formats, size, looping, mobile

### Format support

- MP3 and AAC-in-MP4 (`.m4a`) play in all major browsers. ([MDN audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs))
- Vorbis does not play in Safari. ([MDN audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs))
- MDN's Safari information for Opus is dated: it lists only CAF on macOS 10.13 / iOS 11. ([MDN audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs))
- caniuse is more current: iOS Safari has full Opus support from 18.4, and macOS Safari is still "partial". ([caniuse opus](https://caniuse.com/opus))
- MDN suggests listing several `<source>` elements, for example Opus/WebM first, then AAC, then MP3. ([MDN audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs))

### Looping

- MDN flags looped game music as a case that needs uninterrupted playback. ([MDN audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs))
- In Web Audio, `AudioBufferSourceNode.loop` with `loopStart`/`loopEnd` loops a decoded buffer at precise points. ([MDN loop](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/loop))
- Not verified from a primary source: MP3/AAC encoders add leading and trailing padding, which is why looping a decoded buffer with explicit loop points is the usual workaround. Tracker or procedural playback avoids the issue entirely.

### Size

- jsfxr and ZzFX sounds are bytes-to-kilobytes of text plus a library of 1 KB or more. ([jsfxr](https://github.com/chr15m/jsfxr), [ZzFX](https://github.com/KilledByAPixel/ZzFX))
- Rendered music at 128 kbps is about 1 MB per minute. That figure is arithmetic from ElevenLabs' stated 128–192 kbps MP3 output, not a quoted number. ([ElevenLabs Music docs](https://elevenlabs.io/docs/capabilities/music))

### Mobile autoplay

- Audio started without a user gesture is generally blocked. ([MDN Autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay))
- `navigator.getAutoplayPolicy("audiocontext")` reports the current policy. ([MDN Autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay))
- Firefox blocks Web Audio until the page has sticky activation. ([MDN Autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay))
- The game needs a tap or key press, such as a title screen, before it creates or resumes the AudioContext.

## Open points (not settled by sources)

- Whether a free hobby site on Suno or ElevenLabs free tiers counts as "non-commercial".
- How "chiptune-authentic" AI music sounds compared with tracker output. This needs listening tests, not docs.
- The exact Stable Audio Open 1.0 commercial terms, since the license page doesn't name it.
