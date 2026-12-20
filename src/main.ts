import "./style.css";
import { TouchControls } from "./input/TouchControls";
const touchControls = new TouchControls();
import { installUiAudio } from "./ui/UiAudio";
import { GameMenu, type GameSettings } from "./ui/GameMenu";
import { installKeyboardBindings } from "./ui/KeyboardBindings";
import { AudioDirector } from "./game/AudioDirector";
import { PauseMenu } from "./ui/PauseMenu";
import type { Engine } from "./core/Engine";

installUiAudio();
installKeyboardBindings();

let engine:Engine|null=null;
let settings:GameSettings;
let starting=false;
let active=false;
let pauseMenu:PauseMenu|null=null;
const audio=new AudioDirector();
const menu=new GameMenu(()=>{void startGame();},value=>{
 settings=value;audio.setLevels({musicVolume:value.musicVolume,sfxVolume:value.sfxVolume});window.dispatchEvent(new CustomEvent("gts-audio-levels",{detail:{sfxVolume:value.sfxVolume}}));
 engine?.setGraphicsQuality(value.quality,value.rayTracing);engine?.setSensitivity(value.sensitivity);engine?.setFrameLimit(value.fpsLimit??0);
});
document.addEventListener("pointerdown",event=>{
 const target=event.target as HTMLElement|null;

 if(!active&&!starting&&document.querySelector(".gts-menu.open")&&!target?.closest("[data-start]"))void audio.playMenu();
},true);

function configureAutoGraphics(){
 engine?.configureAutomaticGraphics(!!settings.automatic,report=>{
  settings={...settings,quality:report.quality,rayTracing:false};
  try{localStorage.setItem('gts-settings-v1',JSON.stringify(settings));}catch{}
  pauseMenu?.showAutoReport(report);lastAutoReport=report;
 });
}
let lastAutoReport:{quality:import('./ui/GameMenu').GraphicsQuality;reason:string;gpu:string}|null=null;

function saveAuto(){
 if(!engine||!active)return;
 try{localStorage.setItem("gts-autosave-v1",JSON.stringify({version:1,savedAt:Date.now(),state:engine.saveState()}));}
 catch(error){console.warn("GTS autosave failed",error);}
}
function pauseGame(){
 if(!active||!engine||!pauseMenu)return;
 engine.pause();touchControls.show(false);audio.setPaused(true);saveAuto();pauseMenu.show();
}
function resumeGame(){pauseMenu?.hide();engine?.start();touchControls.show(true);audio.setPaused(false);}
async function startGame(){
 if(starting)return;starting=true;active=false;audio.stop();void audio.playLoading();
 try{
  // Give the loading screen a chance to paint, but never let a background-tab RAF
  // suspend the entire boot sequence indefinitely.
  await new Promise<void>(resolve=>{
   let settled=false;let frame=0;let fallback=0;
   const finish=()=>{
    if(settled)return;settled=true;
    if(frame)cancelAnimationFrame(frame);
    if(fallback)clearTimeout(fallback);
    document.removeEventListener("visibilitychange",onVisibility);
    resolve();
   };
   const onVisibility=()=>{if(document.hidden)finish();};
   document.addEventListener("visibilitychange",onVisibility);
   if(!document.hidden)frame=requestAnimationFrame(finish);
   fallback=window.setTimeout(finish,180);
   if(document.hidden)finish();
  });
  const load=async()=>{
   const [{Engine},{GtaHud},{RadioPlayer}]=await Promise.all([import("./core/Engine"),import("./ui/GtaHud"),import("./game/RadioPlayer")]);
   engine=new Engine(document.querySelector<HTMLCanvasElement>("#game-canvas")!);
   if(settings.automatic)settings={...settings,quality:engine.recommendGraphicsQuality(),rayTracing:false};
   engine.setGraphicsQuality(settings.quality,settings.rayTracing);engine.setSensitivity(settings.sensitivity);engine.setFrameLimit(settings.fpsLimit??0);
   await engine.loadWorld((message,percent)=>menu.setLoading(message,percent));
   configureAutoGraphics();
   try{const saved=JSON.parse(localStorage.getItem("gts-autosave-v1")||"null");if(saved?.state)engine!.restoreSaveState(saved.state);}catch(error){console.warn("Autosave could not be restored",error);}
   await engine.preparePresentation((message,percent)=>menu.setLoading(message,percent));
   const hudEl=document.querySelector<HTMLDivElement>("#hud")!;
   const hud=new GtaHud(hudEl,type=>engine!.requestService(type),open=>engine?.setPhoneVisible(open));
   new RadioPlayer(hudEl);hud.setWorld(engine.getMapEdges());hud.setMapProvider(()=>engine!.getMapFeatures());engine!.setUpdateCallback(position=>hud.update(position));
  };
  await load();
  menu.setLoading("Готово",100);
  await new Promise(resolve=>setTimeout(resolve,180));
  menu.hide();document.querySelector("#hud")!.classList.remove("hidden");audio.stop();engine!.start();active=true;touchControls.show(true);
  pauseMenu=new PauseMenu({
   onResume:resumeGame,
   onMain:()=>{saveAuto();location.reload();},
   onRestart:()=>{localStorage.removeItem("gts-autosave-v1");location.reload();},
   onSave:()=>engine!.saveState(),
   onLoad:state=>{try{engine!.restoreSaveState(state);saveAuto();resumeGame();}catch(error){alert(error instanceof Error?error.message:"Не удалось загрузить сохранение.");}},
   onAudio:levels=>{audio.setLevels(levels);settings={...settings,...levels};window.dispatchEvent(new CustomEvent("gts-audio-levels",{detail:{sfxVolume:levels.sfxVolume}}));},
   onGraphics:(quality,rayTracing,automatic=false)=>{settings={...settings,quality,rayTracing,automatic};try{localStorage.setItem("gts-settings-v1",JSON.stringify(settings));}catch{}engine?.setGraphicsQuality(quality,rayTracing);configureAutoGraphics();},
   fpsLimit:settings.fpsLimit,onFrameLimit:limit=>{settings={...settings,fpsLimit:limit};try{localStorage.setItem("gts-settings-v1",JSON.stringify(settings));}catch{}engine?.setFrameLimit(limit);},
   autoQuality:()=>engine!.recommendGraphicsQuality(),
   onAppearance:kind=>engine!.cycleAppearance(kind),appearanceLabel:engine!.appearanceLabel,
   audio:audio.settings,quality:settings.quality,rayTracing:settings.rayTracing
  });
  if(lastAutoReport&&settings.automatic)pauseMenu.showAutoReport(lastAutoReport);
  window.setInterval(saveAuto,30000);
 }catch(error){
  console.error("GTS world boot failed:",error);
  engine?.destroy();
  engine=null;
  menu.setError(error instanceof Error?error.message:"Неизвестная ошибка загрузки города.");
  audio.stop();
 }finally{starting=false;}
}
document.addEventListener("keydown",event=>{
 if(event.code!=="Escape"||event.repeat||!active)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(pauseMenu?.isOpen())resumeGame();else pauseGame();
},true);
let resumeAfterVisibility = false;
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){
  saveAuto();
  // Remember both an already-running game and a boot sequence that may finish while hidden.
  resumeAfterVisibility = (active && !pauseMenu?.isOpen()) || starting;
  audio.setPaused(true);
  if(active && !pauseMenu?.isOpen())engine?.pause();
 }else if(resumeAfterVisibility){
  resumeAfterVisibility = false;
  if(active && !pauseMenu?.isOpen())engine?.start();
  // Only resume the loading/menu track if the world is still being prepared.
  if(starting && !active)audio.setPaused(false);
 }
});
window.addEventListener("beforeunload",saveAuto);
