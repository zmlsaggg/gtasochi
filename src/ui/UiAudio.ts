/** Original short UI tones generated locally. No extracted game audio, no music changes. */
export function installUiAudio() {
  let context: AudioContext | null = null;
  let last = 0;
  let volume = .8;
  try { volume = Math.max(0,Math.min(1,Number(JSON.parse(localStorage.getItem('gts-audio-v1') || '{}').sfxVolume ?? .8))); } catch { /* defaults */ }
  window.addEventListener('gts-audio-levels', event => {
    volume = Math.max(0,Math.min(1,Number((event as CustomEvent).detail.sfxVolume) || 0));
  });
  const play = (confirm: boolean) => {
    try {
      if (volume <= 0) return;
      const now = performance.now();
      if (!confirm && now-last < 90) return;
      last = now;
      context ??= new AudioContext();
      void context.resume().catch(() => {});
      const start=context.currentTime;
      const oscillator=context.createOscillator(), gain=context.createGain();
      oscillator.type='triangle';
      oscillator.frequency.setValueAtTime(confirm ? 660 : 310,start);
      oscillator.frequency.exponentialRampToValueAtTime(confirm ? 440 : 240,start+.065);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.07*volume,start+.004);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.09);
      oscillator.connect(gain);gain.connect(context.destination);
      oscillator.start(start);oscillator.stop(start+.1);
      oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    } catch { /* Audio is optional; blocked/unsupported audio must never block a menu. */ }
  };
  const control = (target: EventTarget | null) => target instanceof Element ? target.closest('button,select,input[type="range"]') : null;
  document.addEventListener('pointerover', event => {
    const element=control(event.target);
    if (context && element && !(element instanceof HTMLButtonElement && element.disabled) && !(event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) play(false);
  });
  document.addEventListener('click', event=>{const element=control(event.target);if(element && !(element instanceof HTMLButtonElement && element.disabled)) play(true);},true);
  document.addEventListener('change',event=>{if(control(event.target))play(false);});
  document.addEventListener('focusin',event=>{if(context && control(event.target))play(false);});
}
