import voiceBank from "./citizen-voice-bank.json";
export type VoiceStyle='feminine'|'masculine';
/** Local OS speech with a small bundled original synthesized WAV fallback. No cloud endpoint or keys.
 * Prefer local Russian voices; explicit user overrides deal with engines lacking gender metadata.
 */
export class CitizenSpeech {
 private audio:HTMLAudioElement|null=null;
 private volume=.8;private enabled=true;private utterance:SpeechSynthesisUtterance|null=null;
 private chosen:Partial<Record<VoiceStyle,string>>={};private available:SpeechSynthesisVoice[]=[];
 private levels=(event:Event)=>{this.volume=Math.max(0,Math.min(1,(event as CustomEvent).detail?.sfxVolume??this.volume));if(this.audio)this.audio.volume=this.volume;if(!this.volume)this.stop();};
 private refresh=()=>{this.available=typeof speechSynthesis==='undefined'?[]:speechSynthesis.getVoices().filter(v=>v.localService&&/^ru\b/i.test(v.lang));};
 constructor(){try{this.volume=JSON.parse(localStorage.getItem('gts-audio-v1')||'{}').sfxVolume??.8;const saved=JSON.parse(localStorage.getItem('gts-citizen-voices')||'{}');this.chosen=saved.chosen??{};this.enabled=saved.enabled!==false;}catch{}this.refresh();if(typeof speechSynthesis!=='undefined')speechSynthesis.addEventListener('voiceschanged',this.refresh);addEventListener('gts-audio-levels',this.levels);}
 get voices(){this.refresh();return this.available;}
 get on(){return this.enabled;}
 set on(value:boolean){this.enabled=value;if(!value)this.stop();this.save();}
 select(style:VoiceStyle,uri:string){this.chosen[style]=uri;this.save();}
 private save(){try{localStorage.setItem('gts-citizen-voices',JSON.stringify({chosen:this.chosen,enabled:this.enabled}));}catch{}}
 voice(style:VoiceStyle){
  this.refresh();const selected=this.available.find(v=>v.voiceURI===this.chosen[style]);if(selected)return selected;
  const pattern=style==='feminine'?/irina|svetlana|katya|tatyana|milena|anna|female|ирина|светлана|жен/i:/pavel|dmitr|yuri|maxim|mikhail|male\b|павел|дмитр|муж/i;
  return this.available.find(v=>pattern.test(v.name)&&!(style==='masculine'&&/female/i.test(v.name)));
 }
 say(text:string,style:VoiceStyle,age=35){
  this.stop();if(!this.enabled||this.volume<=0)return false;
  const voice=this.voice(style);if(!voice||typeof speechSynthesis==='undefined')return this.recorded(text,style);
  const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang=voice.lang;u.volume=Math.max(0,Math.min(1,this.volume));u.rate=age>58?.88:.98;u.pitch=1;this.utterance=u;u.onend=()=>{if(this.utterance===u)this.utterance=null;};u.onerror=()=>{if(this.utterance===u){this.utterance=null;this.recorded(text,style);}};speechSynthesis.speak(u);return true;
 }
 private recorded(text:string,style:VoiceStyle){
  const name=(voiceBank as Record<string,Record<VoiceStyle,string>>)[text]?.[style];if(!name)return false;
  const audio=new Audio(`${import.meta.env.BASE_URL}audio/citizens/${name}`);audio.preload='none';audio.volume=Math.max(0,Math.min(1,this.volume));this.audio=audio;
  void audio.play().catch(()=>{});audio.onended=()=>{if(this.audio===audio)this.audio=null;};return true;
 }
 stop(){if(this.audio){this.audio.pause();this.audio.removeAttribute('src');this.audio=null;}if(this.utterance&&typeof speechSynthesis!=='undefined')speechSynthesis.cancel();this.utterance=null;}
 dispose(){this.stop();if(typeof speechSynthesis!=='undefined')speechSynthesis.removeEventListener('voiceschanged',this.refresh);removeEventListener('gts-audio-levels',this.levels);}
}
