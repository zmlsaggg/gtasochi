# Original synthesized Russian NPC speech

These are synthetic voices, NOT recordings of voice actors or extracted game assets.
Original dialogue text: this repository, `src/game/citizen-profile.js`.
Generation recipe: `scripts/build-citizen-voices.mjs`.

Build-only synthesizer: eSpeak NG, the npm `espeak-ng` distribution version 1.0.2,
https://github.com/ianmarmour/espeak-ng.js (GPL-3.0-or-later), based on
https://github.com/espeak-ng/espeak-ng . The synthesizer code/WASM is not shipped
with this game. npm integrity:
sha512-Xe4YC7d/+O06zYpsqrJ3LpbETdL/IO8JrnAmWcQEMoRFmMLWU+2y2HnpEkOCnqZfb40MBDVyP4ppfusKdWbPcQ==

Voice configurations: masculine `ru+m3` (pitch 42), feminine `ru+f3` (pitch 57),
148 words/minute. These are stylised synthesizer presets, not claims about a
real speaker's identity. Output: 22,050 Hz mono PCM WAV, generated locally.

Project-created dialogue text and generated WAV output in this directory are
dedicated under CC0-1.0. The build tool's GPL terms remain separate; no engine
code, voice data files, music, third-party recordings or proprietary GTA audio
are redistributed in this directory. eSpeak's GPL license concerns its program,
not automatically the output produced from original input text.

The local prerecorded bank guarantees two distinct voice styles even where
browser/OS Russian TTS voices are unavailable. A suitable local OS voice, when
present, takes precedence. These fallback voices intentionally remain clearly
synthetic; they are not natural actor performances.
