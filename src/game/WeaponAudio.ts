/** Selected CC0 recordings; decoded once after Start, bounded polyphony, SFX bus only. */
export class WeaponAudio{
 private context:AudioContext|null=null;private master:GainNode|null=null;private buffers=new Map<string,AudioBuffer>();private voices=new Set<AudioBufferSourceNode>();private reloadVoice:AudioBufferSourceNode|null=null;private pending:Promise<void>|null=null;private disposed=false;private level=.8;
 constructor(){try{const settings=JSON.parse(localStorage.getItem('gts-settings-v1')??'{}');if(Number.isFinite(settings.sfxVolume))this.level=Math.max(0,Math.min(1,settings.sfxVolume));}catch{}addEventListener('gts-audio-levels',this.levels);}
 private levels=(event:Event)=>{const value=(event as CustomEvent).detail?.sfxVolume;if(Number.isFinite(value)){this.level=Math.max(0,Math.min(1,value));if(this.master&&this.context)this.master.gain.setTargetAtTime(this.level*.45,this.context.currentTime,.02);}};
 unlock(){if(this.context?.state==='suspended')void this.context.resume().catch(()=>{});}
 get volume(){return this.level;}
 prepare(){if(!this.pending)this.pending=this.load();return this.pending;}
 private async load(){try{const ctx=this.context=new AudioContext();this.master=ctx.createGain();this.master.gain.value=this.level*.45;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.ratio.value=8;this.master.connect(limiter).connect(ctx.destination);
 for(const file of ['ak47_shot','deagle_shot','awp_shot','ak47_reload','deagle_reload','remington_reload']){const response=await fetch(`${import.meta.env.BASE_URL}audio/weapons/${file}.ogg`);if(!response.ok)throw new Error(`Weapon audio ${response.status}`);const buffer=await ctx.decodeAudioData(await response.arrayBuffer());if(this.disposed)return;this.buffers.set(file,buffer);}
 }catch(error){console.warn('Weapon recordings unavailable',error);}}
 private play(file:string,rate=1,reload=false,duration?:number){const ctx=this.context,buffer=this.buffers.get(file);if(this.disposed||!ctx||!this.master||!buffer)return false;if(ctx.state==='suspended')void ctx.resume().catch(()=>{});if(this.voices.size>=24){const oldest=this.voices.values().next().value;oldest?.stop();if(oldest)this.voices.delete(oldest);}const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=duration?buffer.duration/duration:rate;source.connect(this.master);this.voices.add(source);source.onended=()=>{this.voices.delete(source);source.disconnect();if(this.reloadVoice===source)this.reloadVoice=null;};source.start();if(reload)this.reloadVoice=source;return true;}
 shot(index:number){return this.play(index===3?'deagle_shot':index===7?'awp_shot':'ak47_shot',index===4?1.2:index===6?.9:1);}
 reload(index:number,duration:number){this.cancelReload();return this.play(index===3?'deagle_reload':index===7?'remington_reload':'ak47_reload',1,true,duration);}
 cancelReload(){this.reloadVoice?.stop();this.reloadVoice=null;}
 dispose(){this.disposed=true;removeEventListener('gts-audio-levels',this.levels);for(const voice of this.voices)voice.stop();this.voices.clear();this.buffers.clear();void this.context?.close().catch(()=>{});}
}
