export type GraphicsQuality="low"|"medium"|"high";
export type GameSettings={quality:GraphicsQuality;sensitivity:number;musicVolume:number;sfxVolume:number;rayTracing:boolean};
const STORAGE_KEY="gts-settings-v1";
export class GameMenu{
  private root:HTMLElement;
  private startButton:HTMLButtonElement;
  private settings:GameSettings;
  private onStart:()=>void;
  private onSettings:(settings:GameSettings)=>void;
  private failed=false;
  private loading=false;
  private loadingVideoTimer:number|undefined;
  private fullscreenButton:HTMLButtonElement|null=null;

  constructor(onStart:()=>void,onSettings:(settings:GameSettings)=>void){
    this.onStart=onStart;this.onSettings=onSettings;this.settings=this.readSettings();
    this.root=document.createElement("section");this.root.className="gts-menu open";
    this.root.innerHTML='<div class="gts-menu-grain"></div><div class="gts-menu-top"><span>GTS · INDEPENDENT BUILD</span><a href="https://github.com/zmlsaggg" target="_blank" rel="noreferrer">DEVELOPER PROFILE ↗</a></div><div class="gts-menu-main"><h1>GRAND THEFT<br><em>SOCHI</em></h1><div data-load-error class="gts-load-error" role="alert"></div><div class="gts-menu-actions"><button data-start>НАЧАТЬ ИГРУ</button><button data-settings>НАСТРОЙКИ</button><button data-credits>АВТОРЫ И ЛИЦЕНЗИИ</button></div></div><div class="gts-menu-bottom"><span>WASD DRIVE · M MAP · P PHONE · R RADIO</span><span>AN INDEPENDENT FAN-MADE PROJECT · NOT AFFILIATED WITH OR ENDORSED BY ROCKSTAR GAMES</span></div><div class="gts-settings"><header><b>НАСТРОЙКИ</b><button data-back>НАЗАД</button></header><label>ГРАФИКА<select data-quality><option value="low">Низкая</option><option value="medium">Средняя</option><option value="high">Высокая</option></select></label><label>ЧУВСТВИТЕЛЬНОСТЬ <output data-sensitivity-value>1.00×</output><input data-sensitivity type="range" min=".5" max="2" step=".05"></label><label>МУЗЫКА <output data-music-value>55%</output><input data-music type="range" min="0" max="1" step=".01"></label><label>ЗВУКИ <output data-sfx-value>80%</output><input data-sfx type="range" min="0" max="1" step=".01"></label><label class="gts-ray-toggle">ЭКСПЕРИМЕНТАЛЬНЫЕ ЛУЧИ <input data-rays type="checkbox"></label><button type="button" data-fullscreen>ВО ВЕСЬ ЭКРАН</button><small data-fullscreen-status></small><p>Аппаратная трассировка лучей недоступна в WebGL. Переключатель включает экспериментальный высококачественный режим теней. Все настройки сохраняются локально.</p><button data-apply>ПРИМЕНИТЬ</button></div><div class="gts-credits"><header><b>АВТОРЫ И ЛИЦЕНЗИИ</b><button data-back>НАЗАД</button></header><p>Разработка: <a href="https://github.com/zmlsaggg" target="_blank" rel="noreferrer">zmlsaggg · GitHub</a></p><p>Карта: OpenStreetMap contributors · Terrain: Mapzen/Tilezen.</p><p>Архитектура: процедурные здания по контурам OSM. Оружейные GLB: Vinish.Dev, CC BY 4.0. Радиокаталог: Radio Browser.</p></div>';
    document.querySelector("#game-root")?.append(this.root);
    this.startButton=this.root.querySelector<HTMLButtonElement>("[data-start]")!;
    this.startButton.addEventListener("click",()=>{if(this.loading)return;if(this.failed){location.reload();return;}this.setLoading("Подготавливаем игру…");this.onStart();});
    document.querySelector<HTMLButtonElement>("#loading-retry")?.addEventListener("click",()=>location.reload());
    this.root.querySelector("[data-settings]")!.addEventListener("click",()=>this.showPanel(".gts-settings"));
    this.root.querySelector("[data-credits]")!.addEventListener("click",()=>this.showPanel(".gts-credits"));
    this.root.querySelectorAll("[data-back]").forEach(button=>button.addEventListener("click",()=>this.showPanel(null)));
    const quality=this.root.querySelector<HTMLSelectElement>("[data-quality]")!;
    const sensitivity=this.root.querySelector<HTMLInputElement>("[data-sensitivity]")!;
    const output=this.root.querySelector<HTMLOutputElement>("[data-sensitivity-value]")!;
    const music=this.root.querySelector<HTMLInputElement>("[data-music]")!,sfx=this.root.querySelector<HTMLInputElement>("[data-sfx]")!,rays=this.root.querySelector<HTMLInputElement>("[data-rays]")!;
    const musicOut=this.root.querySelector<HTMLOutputElement>("[data-music-value]")!,sfxOut=this.root.querySelector<HTMLOutputElement>("[data-sfx-value]")!;
    music.value=String(this.settings.musicVolume);sfx.value=String(this.settings.sfxVolume);rays.checked=this.settings.rayTracing;
    musicOut.value=Math.round(this.settings.musicVolume*100)+"%";sfxOut.value=Math.round(this.settings.sfxVolume*100)+"%";
    music.addEventListener("input",()=>musicOut.value=Math.round(Number(music.value)*100)+"%");
    sfx.addEventListener("input",()=>sfxOut.value=Math.round(Number(sfx.value)*100)+"%");
    quality.value=this.settings.quality;sensitivity.value=String(this.settings.sensitivity);
    output.value=this.settings.sensitivity.toFixed(2)+"×";
    sensitivity.addEventListener("input",()=>output.value=Number(sensitivity.value).toFixed(2)+"×");
    this.root.querySelector("[data-apply]")!.addEventListener("click",()=>{
      this.settings={quality:quality.value as GraphicsQuality,sensitivity:Number(sensitivity.value),musicVolume:Number(music.value),sfxVolume:Number(sfx.value),rayTracing:rays.checked};
      localStorage.setItem(STORAGE_KEY,JSON.stringify(this.settings));this.onSettings(this.settings);this.showPanel(null);
    });
    this.fullscreenButton=this.root.querySelector<HTMLButtonElement>("[data-fullscreen]")!;
    const fullscreenStatus=this.root.querySelector<HTMLElement>("[data-fullscreen-status]")!;
    const syncFullscreen=()=>{
      const active=!!document.fullscreenElement;
      this.fullscreenButton!.textContent=active?"ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА":"ВО ВЕСЬ ЭКРАН";
      fullscreenStatus.textContent=active?"Полноэкранный режим включён":"";
    };
    this.fullscreenButton.addEventListener("click",async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      }catch{
        fullscreenStatus.textContent="Этот браузер не разрешил полноэкранный режим.";
        return;
      }
      syncFullscreen();
    });
    document.addEventListener("fullscreenchange",syncFullscreen);
    syncFullscreen();
    this.onSettings(this.settings);
  }

  private readSettings():GameSettings{
    try{const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");return{quality:["low","medium","high"].includes(parsed.quality)?parsed.quality:"high",sensitivity:Number.isFinite(parsed.sensitivity)?Math.min(2,Math.max(.5,parsed.sensitivity)):1,musicVolume:Number.isFinite(parsed.musicVolume)?Math.max(0,Math.min(1,parsed.musicVolume)):.55,sfxVolume:Number.isFinite(parsed.sfxVolume)?Math.max(0,Math.min(1,parsed.sfxVolume)):.8,rayTracing:parsed.rayTracing===true};}
    catch{return{quality:"high",sensitivity:1,musicVolume:.55,sfxVolume:.8,rayTracing:false};}
  }

  private startLoadingVideo(){
    const video=document.querySelector<HTMLVideoElement>("#loading-video");
    if(!video||video.dataset.started==="true")return;
    video.dataset.started="true";
    video.src=`${import.meta.env.BASE_URL}videos/gts-loading.mp4`;
    video.load();
    // Give the compressed city snapshot first use of the connection.
    this.loadingVideoTimer=window.setTimeout(()=>{
      void video.play().then(()=>document.querySelector("#loading-screen")?.classList.add("video-active")).catch(()=>{});
    },1200);
  }
  private stopLoadingVideo(){
    if(this.loadingVideoTimer!==undefined)clearTimeout(this.loadingVideoTimer);
    const video=document.querySelector<HTMLVideoElement>("#loading-video");
    if(video){video.pause();video.currentTime=0;}
    document.querySelector("#loading-screen")?.classList.remove("video-active");
  }
  setLoading(message:string){
    this.loading=true;this.failed=false;this.startButton.disabled=true;this.startButton.textContent="ЗАГРУЖАЕМ ГОРОД…";
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent=message;
    const screen=document.querySelector<HTMLElement>("#loading-screen");screen?.classList.remove("hidden");
    const status=document.querySelector<HTMLElement>("#loading-status");if(status)status.textContent=message;
    document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.add("hidden");
    // Start the video only after the critical city archive is downloaded; never compete with map transfer.
    if(message.includes("Архив распакован")||message.includes("Стартовый район готов"))this.startLoadingVideo();
  }
  hide(){this.root.classList.remove("open");document.querySelector("#loading-screen")?.classList.add("hidden");this.stopLoadingVideo();}
  setReady(){this.loading=false;this.failed=false;this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent="";this.startButton.disabled=false;this.startButton.textContent="НАЧАТЬ ИГРУ";document.querySelector("#loading-screen")?.classList.add("hidden");this.stopLoadingVideo();}
  setError(message:string){
    this.loading=false;this.failed=true;this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent=message;
    this.startButton.disabled=false;this.startButton.textContent="ПОВТОРИТЬ ЗАГРУЗКУ";
    const status=document.querySelector<HTMLElement>("#loading-status");if(status)status.textContent=message;
    document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.remove("hidden");
    this.stopLoadingVideo();
  }
  private showPanel(selector:string|null){
    this.root.querySelector(".gts-settings")!.classList.toggle("visible",selector===".gts-settings");
    this.root.querySelector(".gts-credits")!.classList.toggle("visible",selector===".gts-credits");
  }
  destroy(){this.root.remove();}
}
