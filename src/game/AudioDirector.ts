export type AudioLevels={musicVolume:number;sfxVolume:number};
const clamp=(value:number)=>Math.max(0,Math.min(1,Number(value)||0));
export class AudioDirector{
  private music=new Audio();
  private levels:AudioLevels={musicVolume:.55,sfxVolume:.8};
  constructor(){this.music.preload="auto";this.music.loop=true;this.levels=this.read();this.music.volume=this.levels.musicVolume;}
  private read():AudioLevels{try{const value=JSON.parse(localStorage.getItem("gts-audio-v1")||"{}");return{musicVolume:clamp(value.musicVolume??.55),sfxVolume:clamp(value.sfxVolume??.8)};}catch{return{musicVolume:.55,sfxVolume:.8};}}
  get settings(){return {...this.levels};}
  setLevels(levels:AudioLevels){this.levels={musicVolume:clamp(levels.musicVolume),sfxVolume:clamp(levels.sfxVolume)};this.music.volume=this.levels.musicVolume;localStorage.setItem("gts-audio-v1",JSON.stringify(this.levels));window.dispatchEvent(new CustomEvent("gts-audio-levels",{detail:this.settings}));}
  async playMenu(){await this.play(`${import.meta.env.BASE_URL}audio/main-menu.mp3`);}
  async playLoading(){await this.play(`${import.meta.env.BASE_URL}audio/load.mp3`);}
  private async play(src:string){if(this.music.src!==new URL(src,location.href).href){this.music.pause();this.music.src=src;this.music.currentTime=0;}this.music.volume=this.levels.musicVolume;try{await this.music.play();}catch(error){console.info("Music playback awaits a browser gesture.",error);}}
  stop(){this.music.pause();}
  setPaused(paused:boolean){if(paused)this.music.pause();else if(this.music.src)void this.music.play().catch(()=>{});}
  getSfxVolume(){return this.levels.sfxVolume;}
  playUiClick(){if(this.levels.sfxVolume<=0)return;try{const context=new AudioContext();const oscillator=context.createOscillator();const gain=context.createGain();oscillator.type="sine";oscillator.frequency.setValueAtTime(620,context.currentTime);oscillator.frequency.exponentialRampToValueAtTime(360,context.currentTime+.055);gain.gain.setValueAtTime(.035*this.levels.sfxVolume,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.06);oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+.065);oscillator.onended=()=>void context.close();}catch{}}
  destroy(){this.music.pause();this.music.removeAttribute("src");}
}