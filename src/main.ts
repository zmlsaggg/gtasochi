import "./style.css";
import { installUiAudio } from "./ui/UiAudio";
installUiAudio();
import { GameMenu, type GameSettings } from "./ui/GameMenu";
import { AudioDirector } from "./game/AudioDirector";
import { PauseMenu } from "./ui/PauseMenu";
import type { Engine } from "./core/Engine";

let engine:Engine|null=null;
let settings:GameSettings;
let starting=false;
let active=false;
let pauseMenu:PauseMenu|null=null;
const audio=new AudioDirector();
const menu=new GameMenu(()=>{void startGame();},value=>{
 settings=value;audio.setLevels({musicVolume:value.musicVolume,sfxVolume:value.sfxVolume});window.dispatchEvent(new CustomEvent("gts-audio-levels",{detail:{sfxVolume:value.sfxVolume}}));
 engine?.setGraphicsQuality(value.quality,value.rayTracing);engine?.setSensitivity(value.sensitivity);
});
document.addEventListener("pointerdown",event=>{
 const target=event.target as HTMLElement|null;

 if(!active&&!starting&&document.querySelector(".gts-menu.open")&&!target?.closest("[data-start]"))void audio.playMenu();
},true);

function saveAuto(){
 if(!engine||!active)return;
 try{localStorage.setItem("gts-autosave-v1",JSON.stringify({version:1,savedAt:Date.now(),state:engine.saveState()}));}
 catch(error){console.warn("GTS autosave failed",error);}
}
function pauseGame(){
 if(!active||!engine||!pauseMenu)return;
 engine.pause();audio.setPaused(true);saveAuto();pauseMenu.show();
}
function resumeGame(){pauseMenu?.hide();engine?.start();audio.setPaused(false);}
async function startGame(){
 if(starting)return;starting=true;active=false;audio.stop();void audio.playLoading();
 let timer:number|undefined;let expired=false;
 try{
  await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  const load=async()=>{
   const [{Engine},{GtaHud},{RadioPlayer}]=await Promise.all([import("./core/Engine"),import("./ui/GtaHud"),import("./game/RadioPlayer")]);
   engine=new Engine(document.querySelector<HTMLCanvasElement>("#game-canvas")!);
   engine.setGraphicsQuality(settings.quality,settings.rayTracing);engine.setSensitivity(settings.sensitivity);
   await engine.loadWorld(message=>{if(!expired)menu.setLoading(message);});
   if(expired)return;
   try{const saved=JSON.parse(localStorage.getItem("gts-autosave-v1")||"null");if(saved?.state)engine!.restoreSaveState(saved.state);}catch(error){console.warn("Autosave could not be restored",error);}
   const hudEl=document.querySelector<HTMLDivElement>("#hud")!;
   const hud=new GtaHud(hudEl,type=>engine!.requestService(type));
   new RadioPlayer(hudEl);hud.setWorld(engine.getMapEdges());engine!.setUpdateCallback(position=>hud.update(position));
  };
  await Promise.race([load(),new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>{expired=true;reject(new Error("Подготовка города превысила 240 секунд. Проверьте соединение и попробуйте ещё раз."));},240000);})]);
  menu.hide();document.querySelector("#hud")!.classList.remove("hidden");audio.stop();engine!.start();active=true;
  pauseMenu=new PauseMenu({
   onResume:resumeGame,
   onMain:()=>{saveAuto();location.reload();},
   onRestart:()=>{localStorage.removeItem("gts-autosave-v1");location.reload();},
   onSave:()=>engine!.saveState(),
   onLoad:state=>{try{engine!.restoreSaveState(state);saveAuto();resumeGame();}catch(error){alert(error instanceof Error?error.message:"Не удалось загрузить сохранение.");}},
   onAudio:levels=>{audio.setLevels(levels);settings={...settings,...levels};window.dispatchEvent(new CustomEvent("gts-audio-levels",{detail:{sfxVolume:levels.sfxVolume}}));},
   onGraphics:(quality,rayTracing)=>{settings={...settings,quality,rayTracing};localStorage.setItem("gts-settings-v1",JSON.stringify(settings));engine?.setGraphicsQuality(quality,rayTracing);},
   audio:audio.settings,quality:settings.quality,rayTracing:settings.rayTracing
  });
  window.setInterval(saveAuto,30000);
 }catch(error){console.error("GTS world boot failed:",error);menu.setError(error instanceof Error?error.message:"Неизвестная ошибка загрузки города.");audio.stop();}
 finally{clearTimeout(timer);starting=false;}
}
document.addEventListener("keydown",event=>{
 if(event.code!=="Escape"||event.repeat||!active)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(pauseMenu?.isOpen())resumeGame();else pauseGame();
},true);
document.addEventListener("visibilitychange",()=>{if(document.hidden)saveAuto();});
window.addEventListener("beforeunload",saveAuto);
