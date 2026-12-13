/** Local menu/interact sound effects from public/audio. */
export function installUiAudio() {
  let volume = .8;
  try { volume = Math.max(0, Math.min(1, Number(JSON.parse(localStorage.getItem("gts-settings-v1") || "{}").sfxVolume ?? .8))); } catch { /* defaults */ }
  const hover = new Audio(`${import.meta.env.BASE_URL}audio/gta-menu-peak.mp3`);
  const click = new Audio(`${import.meta.env.BASE_URL}audio/gta-menu-click.mp3`);
  for (const audio of [hover, click]) { audio.preload = "auto"; audio.volume = volume; }
  window.addEventListener("gts-audio-levels", event => {
    const detail = (event as CustomEvent<{sfxVolume?:number}>).detail;
    if (typeof detail?.sfxVolume === "number") volume = Math.max(0, Math.min(1, detail.sfxVolume));
    hover.volume = click.volume = volume;
  });
  const control = (target: EventTarget | null) => target instanceof Element
    ? target.closest("button,a,select,input[type=range],input[type=checkbox],[role=button],[data-interactive]") : null;
  const play = (audio: HTMLAudioElement) => {
    if (volume <= 0) return;
    try { const instance = audio.cloneNode(true) as HTMLAudioElement; instance.volume = volume; void instance.play().catch(() => {}); } catch { /* optional audio */ }
  };
  let lastHover = 0;
  document.addEventListener("pointerover", event => {
    const element = control(event.target);
    if (!element || (element instanceof HTMLButtonElement && element.disabled) ||
      (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) return;
    const now = performance.now(); if (now - lastHover < 85) return; lastHover = now; play(hover);
  });
  document.addEventListener("click", event => {
    const element = control(event.target);
    if (element && !(element instanceof HTMLButtonElement && element.disabled)) play(click);
  }, true);
  document.addEventListener("change", event => { if (control(event.target)) play(click); });
}
