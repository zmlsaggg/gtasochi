# Selected freely licensed weapon recordings

Mirror/source: https://github.com/Deases/GunLib at commit `4725b0228d7c2b75502ece8456064528e4b62bed`.
Exact upstream credit list is preserved in `UPSTREAM-CREDITS.txt`; CC0 legal text is preserved in `LICENSE-CC0.txt`. `provenance.json` pins every included file's SHA-256. Files are unmodified Ogg recordings from that revision.

Selected files: `ak47_shot.ogg`, `deagle_shot.ogg`, `awp_shot.ogg`, `ak47_reload.ogg`, `deagle_reload.ogg`, `remington_reload.ogg`.

Upstream credits for these recording families list:
- AK47 Shot — LeMudCrab, CC0.
- AK-47 assault rifle mechanics/reloading — serøutōnin--deprivəd, CC0.
- Desert Eagle Gunshot — elliotlp, CC0; Magnum Research Desert Eagle — areniporgen, CC0.
- Desert Eagle Reload [Air Soft] — TheRichardGamer, CC0.
- Sniper Fire — qubodup, CC0; Shotgun reload sfx — lumikon, CC0.

Upstream lists several sources without a strict file-to-source manifest, so the complete original credits are retained rather than inventing a unique attribution where ambiguous. **The noncommercial `remington_shot.ogg` is deliberately NOT included.** Do not assume every other file in the source repository is CC0.

Runtime mapping: pistol uses Desert Eagle recordings; rifle uses AK47; SMG/minigun reuse the rifle shot at different playback rates; shotgun uses the included heavy sniper report and shotgun reload (not a newly recorded shotgun report). Reload playback duration is fitted to the existing game's animation time using playback rate; this also changes pitch. A bounded WebAudio bus handles SFX level, overlapping reports and cancellation. These are recordings, not music; the background soundtrack is unchanged.
