export type GraphicsQuality="low"|"medium"|"high";
export type GameSettings={quality:GraphicsQuality;sensitivity:number};
const STORAGE_KEY="gts-settings-v1";
export class GameMenu{
  private root:HTMLElement;
  private startButton:HTMLButtonElement;
  private settings:GameSettings;
  private onStart:()=>void;
  private onSettings:(settings:GameSettings)=>void;
  private failed=false;
  private loading=false;

  constructor(onStart:()=>void,onSettings:(settings:GameSettings)=>void){
    this.onStart=onStart;this.onSettings=onSettings;this.settings=this.readSettings();
    this.root=document.createElement("section");this.root.className="gts-menu open";
    this.root.innerHTML='<div class="gts-menu-grain"></div><div class="gts-menu-top"><span>GTS · INDEPENDENT BUILD</span><a href="https://github.com/zmlsaggg" target="_blank" rel="noreferrer">DEVELOPER PROFILE ↗</a></div><div class="gts-menu-main"><h1>GRAND THEFT<br><em>SOCHI</em></h1><div data-load-error class="gts-load-error" role="alert"></div><div class="gts-menu-actions"><button data-start>НАЧАТЬ ИГРУ</button><button data-settings>НАСТРОЙКИ</button><button data-credits>АВТОРЫ И ЛИЦЕНЗИИ</button></div></div><div class="gts-menu-bottom"><span>WASD DRIVE · M MAP · P PHONE · R RADIO</span><span>AN INDEPENDENT FAN-MADE PROJECT · NOT AFFILIATED WITH OR ENDORSED BY ROCKSTAR GAMES</span></div><div class="gts-settings"><header><b>НАСТРОЙКИ</b><button data-back>НАЗАД</button></header><label>ГРАФИКА<select data-quality><option value="low">Низкая</option><option value="medium">Средняя</option><option value="high">Высокая</option></select></label><label>ЧУВСТВИТЕЛЬНОСТЬ <output data-sensitivity-value>1.00×</output><input data-sensitivity type="range" min=".5" max="2" step=".05"></label><p>Стандартное управление — 1.00×. Настройка сохраняется в этом браузере.</p><button data-apply>ПРИМЕНИТЬ</button></div><div class="gts-credits"><header><b>АВТОРЫ И ЛИЦЕНЗИИ</b><button data-back>НАЗАД</button></header><p>Разработка: <a href="https://github.com/zmlsaggg" target="_blank" rel="noreferrer">zmlsaggg · GitHub</a></p><p>Карта: OpenStreetMap contributors · Terrain: Mapzen/Tilezen.</p><p>Архитектура: процедурные здания по контурам OSM. Оружейные GLB: Vinish.Dev, CC BY 4.0. Радиокаталог: Radio Browser.</p></div>';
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
    quality.value=this.settings.quality;sensitivity.value=String(this.settings.sensitivity);
    output.value=this.settings.sensitivity.toFixed(2)+"×";
    sensitivity.addEventListener("input",()=>output.value=Number(sensitivity.value).toFixed(2)+"×");
    this.root.querySelector("[data-apply]")!.addEventListener("click",()=>{
      this.settings={quality:quality.value as GraphicsQuality,sensitivity:Number(sensitivity.value)};
      localStorage.setItem(STORAGE_KEY,JSON.stringify(this.settings));this.onSettings(this.settings);this.showPanel(null);
    });
    this.onSettings(this.settings);
  }

  private readSettings():GameSettings{
    try{const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");return{quality:["low","medium","high"].includes(parsed.quality)?parsed.quality:"high",sensitivity:Number.isFinite(parsed.sensitivity)?Math.min(2,Math.max(.5,parsed.sensitivity)):1};}
    catch{return{quality:"high",sensitivity:1};}
  }

  setLoading(message:string){this.loading=true;this.failed=false;this.startButton.disabled=true;this.startButton.textContent="ЗАГРУЖАЕМ ГОРОД…";this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent=message;const screen=document.querySelector<HTMLElement>("#loading-screen");screen?.classList.remove("hidden");const status=document.querySelector<HTMLElement>("#loading-status");if(status)status.textContent=message;document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.add("hidden");}
  hide(){this.root.classList.remove("open");document.querySelector("#loading-screen")?.classList.add("hidden");}
  setReady(){this.loading=false;this.failed=false;this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent="";this.startButton.disabled=false;this.startButton.textContent="НАЧАТЬ ИГРУ";document.querySelector("#loading-screen")?.classList.add("hidden");}
  setError(message:string){this.loading=false;this.failed=true;this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent=message;this.startButton.disabled=false;this.startButton.textContent="ПОВТОРИТЬ ЗАГРУЗКУ";const status=document.querySelector<HTMLElement>("#loading-status");if(status)status.textContent=message;document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.remove("hidden");}
  private showPanel(selector:string|null){
    this.root.querySelector(".gts-settings")!.classList.toggle("visible",selector===".gts-settings");
    this.root.querySelector(".gts-credits")!.classList.toggle("visible",selector===".gts-credits");
  }
  destroy(){this.root.remove();}
}
