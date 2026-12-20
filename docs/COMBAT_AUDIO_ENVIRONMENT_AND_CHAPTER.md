# Combat presentation, environmental continuity and “Чужая частота”

## Combat
A melee hit previously ended by spawning a yellow tracer, despite not spawning a ballistic projectile. Removed that tracer. Fists, brass knuckles and the bat retain contact queries/damage and swing animation, but produce no projectile, tracer, muzzle flash or firearm sound. Switching weapons also clears a lingering muzzle light. Already airborne firearm bullets remain real firearm projectiles, not newly created melee bullets.

Six selected CC0 Ogg recordings are shipped locally, decoded once during Start preparation, and reused. The bounded 24-voice WebAudio bus has a compressor and respects the existing SFX volume event independently of music. Reload sound starts only when reload actually starts and cancels on weapon switching, blocked controls, entering interiors or disabling weapons. Hidden/disabled weapon updates also cancel reload state and let existing tracers expire. A quiet synthesised fallback remains for failed/unsupported audio decoding and honours SFX mute. Browser autoplay policy can still require a user gesture to resume the audio context.

See `public/audio/weapons/README.md`, the pinned provenance manifest, exact upstream credits and CC0 legal text. Files were selected individually; the source's noncommercial shotgun report is explicitly excluded. SMG/minigun reuse pitched rifle audio, and the shotgun reuses a heavy rifle report, not a claim of individually recorded sounds for every gun. Reload duration fitting changes pitch. This is an improved small recording set, not a full spatial studio mix.

The new ammo card separates magazine/reserve, weapon name, low/empty state and reload progress. UI updates are stamp-cached. It is hidden for melee, driving/blocked input and disabled combat. Mobile layout is compact; current reload/aim bindings remain T/right mouse.

## Environment
Photographic bough cards now have restrained shader wind, strengthened by rainy weather. Shared uniforms and existing materials keep the same foliage draw-call budget; this is visual sway, not physics-driven branches or a new forest dataset.

Ground scatter previously reseeded its entire 150 m patch whenever the player crossed a 28 m update boundary. It now samples stable global cells, with world-seeded jitter/rotation and nearest-budgeted shrubs. Shared sample positions survive crossing cells instead of all grass teleporting. Water, roads/building exclusions and existing instance ceilings remain; quality changes and outer budget boundaries can still change visible samples. This is local continuity/polish, not parity with GTA VI's world fidelity.

## Story continuation
Stages 0–9 and the existing three jobs remain compatible with saves. Stage 9 now offers **Чужая частота**:
1. Diagnose the first road-network station on foot, stationary for three seconds, then interact to collect its log.
2. Repeat at the second station; progress resets if the character moves/leaves/dies. A drive-by cannot complete an inspection.
3. Return to Ilya, read the dialogue and explicitly choose whether to close the compromised channel (1000 ₽) or sell fictional subscriber coordinates to an intermediary (1800 ₽).

Stage 13 and the ending choice persist in the save. Choice completion changes state before paying the reward and cannot pay both branches through repeated clicks. The different reward/outro is implemented; a citywide faction/reputation simulation, branching follow-up campaign, voice acting and new cinematics are **not** implemented. Station positions reuse the existing sampled road destinations, not invented real-world infrastructure. Degenerate fixture/sparse graphs may offer coincident destinations.

## Checks
Build/unit suite plus browser regressions for three melee slots (zero bullet/tracer/flash/audio, preserved contact), ranged projectile/tracer, six decoded recordings, reload cancellation/SFX mute, ammo state, stable ground samples across a cell boundary, original three jobs and the new diagnostic/ending progression. Existing startup readiness, SSR black-frame sampling, vehicles, interiors and lazy Start tests remain in the full harness. Fixtures run on software WebGL, not full-city physical-GPU profiling. No background music changes or heavy assets before Start.
