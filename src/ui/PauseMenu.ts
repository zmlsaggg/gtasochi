import {normalizeFPSLimit,fpsOptions} from '../render/frame-pacer.js';
import {detectAutoQuality} from "../render/graphics-presets.js";
import type { AudioLevels } from "../game/AudioDirector";
import { renderKeyBindings } from "./KeyboardBindings";

export type SaveState = { version: 1; savedAt: number; state: unknown };
const KEY = "gts-save-slot-";
type Quality = import("./GameMenu").GraphicsQuality;

export class PauseMenu {
  private root: HTMLElement;
  private onResume: () => void;
  private onMain: () => void;
  private onRestart: () => void;
  private onSave: (slot: number) => unknown;
  private onLoad: (state: unknown) => void;
  private onAudio: (levels: AudioLevels) => void;
  private onGraphics: (quality: Quality, rayTracing: boolean,automatic?:boolean) => void;
  private quality: Quality;

  constructor(options: {
    onResume: () => void;
    onMain: () => void;
    onRestart: () => void;
    onSave: (slot: number) => unknown;
    onLoad: (state: unknown) => void;
    onAudio: (levels: AudioLevels) => void;
    onGraphics: (quality: Quality, rayTracing: boolean,automatic?:boolean) => void;
    audio: AudioLevels;
    fpsLimit?:number;onFrameLimit?:(limit:number)=>void;
    autoQuality?:()=>Quality;
    quality: Quality;
    onAppearance?:(kind:'outfit'|'hair')=>string;
    appearanceLabel?:string;
    rayTracing: boolean;
  }) {
    this.onResume = options.onResume;
    this.onMain = options.onMain;
    this.onRestart = options.onRestart;
    this.onSave = options.onSave;
    this.onLoad = options.onLoad;
    this.onAudio = options.onAudio;
    this.onGraphics = options.onGraphics;
    this.quality = options.quality;

    this.root = document.createElement("section");
    this.root.className = "gts-pause hidden";
    this.root.innerHTML = `
      <div class="gts-pause-card">
        <div class="gts-pause-kicker">SOCHI · ПАУЗА</div>
        <h2>ПАУЗА</h2>
        <div class="gts-pause-actions">
          <button data-resume>ПРОДОЛЖИТЬ</button>
          <button data-restart>БЫСТРЫЙ ПЕРЕЗАПУСК</button>
          <button data-main>В ГЛАВНОЕ МЕНЮ</button>
        </div>
        <section class="gts-pause-section">
          <h3>БЫСТРЫЕ НАСТРОЙКИ</h3>
          <label class="gts-pause-setting"><span>МУЗЫКА</span><input data-music type="range" min="0" max="1" step=".01"></label>
          <label class="gts-pause-setting"><span>ЗВУКИ</span><input data-sfx type="range" min="0" max="1" step=".01"></label>
          <div class="gts-pause-setting gts-pause-quality"><span>ГРАФИКА</span><div class="gts-segmented" data-quality>
            <button type="button" data-quality-option="minimum">МИНИМАЛЬНАЯ</button><button type="button" data-quality-option="low">НИЗКО</button>
            <button type="button" data-quality-option="medium">СРЕДНЕ</button>
            <button type="button" data-quality-option="high">ВЫСОКО</button><button type="button" data-quality-option="maximum">МАКСИМАЛЬНАЯ</button><button type="button" data-auto-quality>АВТО</button>
          </div></div>
          <label class="gts-pause-setting"><span>ЛИМИТ FPS</span><select data-fps-limit>${fpsOptions()}</select></label>
          <p>NO LIMIT не обходит VSync браузера. При установленном лимите замер Auto приостановлен.</p>
          <p data-auto-report style="font:12px/1.5 sans-serif;overflow-wrap:anywhere">Авто: оценка GPU после Start и проверка реальных кадров в игре.</p>
          <label class="gts-setting-toggle"><span>ЭКРАННАЯ ТРАССИРОВКА · SSR</span><input data-rays type="checkbox"><span class="gts-switch-track"></span></label>
        </section>
        <section class="gts-pause-section">
          <h3>ВНЕШНОСТЬ ГЕРОЯ</h3>
          <p data-appearance-label></p><button type="button" data-outfit>СМЕНИТЬ ОДЕЖДУ</button> <button type="button" data-hair>СМЕНИТЬ ПРИЧЁСКУ</button>
        </section>
        <section class="gts-pause-section">
          <h3>УПРАВЛЕНИЕ</h3>
          <div data-keybindings class="gts-keybindings"></div>
        </section>
        <section class="gts-saves">
          <h3>ЛОКАЛЬНЫЕ СОХРАНЕНИЯ</h3>
          <div data-slots></div>
          <small>5 слотов в этом браузере · автосохранение включено</small>
        </section>
        <div class="gts-pause-hint">ESC — ВЕРНУТЬСЯ В ИГРУ</div>
      </div>`;
    document.querySelector("#game-root")!.append(this.root);

    const fps=this.root.querySelector<HTMLSelectElement>('[data-fps-limit]')!;fps.value=String(normalizeFPSLimit(options.fpsLimit));fps.addEventListener('change',()=>options.onFrameLimit?.(normalizeFPSLimit(Number(fps.value))));
    this.root.querySelector("[data-resume]")!.addEventListener("click", () => this.onResume());
    this.root.querySelector("[data-main]")!.addEventListener("click", () => this.onMain());
    this.root.querySelector("[data-restart]")!.addEventListener("click", () => this.onRestart());

    const music = this.root.querySelector<HTMLInputElement>("[data-music]")!;
    const sfx = this.root.querySelector<HTMLInputElement>("[data-sfx]")!;
    music.value = String(options.audio.musicVolume);
    sfx.value = String(options.audio.sfxVolume);
    const applyAudio = () => this.onAudio({ musicVolume: Number(music.value), sfxVolume: Number(sfx.value) });
    music.addEventListener("input", applyAudio);
    sfx.addEventListener("input", applyAudio);

    const rays = this.root.querySelector<HTMLInputElement>("[data-rays]")!;
    rays.checked = options.rayTracing;
    this.root.querySelectorAll<HTMLButtonElement>("[data-quality-option]").forEach(button => {
      button.classList.toggle("is-active", button.dataset.qualityOption === this.quality);
      button.addEventListener("click", () => {
        this.quality = button.dataset.qualityOption as Quality;
        rays.checked=this.quality==="maximum";
        this.root.querySelectorAll("[data-quality-option]").forEach(option =>
          option.classList.toggle("is-active", (option as HTMLButtonElement).dataset.qualityOption === this.quality));
        this.root.querySelector('[data-auto-report]')!.textContent='Ручной режим — автоматические изменения отключены.';
        this.onGraphics(this.quality, rays.checked);
      });
    });
    this.root.querySelector('[data-auto-quality]')!.addEventListener('click',()=>{
      this.quality=options.autoQuality?.()??detectAutoQuality();rays.checked=false;
      this.root.querySelectorAll<HTMLButtonElement>('[data-quality-option]').forEach(b=>b.classList.toggle('is-active',b.dataset.qualityOption===this.quality));
      this.onGraphics(this.quality,false,true);
    });
    rays.addEventListener("change", () => {this.root.querySelector('[data-auto-report]')!.textContent='Ручной режим — автоматические изменения отключены.';this.onGraphics(this.quality, rays.checked);});
    renderKeyBindings(this.root.querySelector<HTMLElement>("[data-keybindings]")!);
    const appearance=this.root.querySelector<HTMLElement>('[data-appearance-label]')!;appearance.textContent=options.appearanceLabel??'';
    for(const kind of ['outfit','hair'] as const){const button=this.root.querySelector<HTMLButtonElement>(`[data-${kind}]`)!;button.disabled=!options.onAppearance;button.onclick=()=>{appearance.textContent=options.onAppearance?.(kind)??'';};}
    this.renderSlots();
  }

  showAutoReport(report:{quality:Quality;reason:string;gpu:string}){
    this.quality=report.quality;
    this.root.querySelectorAll<HTMLButtonElement>('[data-quality-option]').forEach(b=>b.classList.toggle('is-active',b.dataset.qualityOption===report.quality));
    this.root.querySelector('[data-auto-report]')!.textContent=`АВТО · ${report.quality} · ${report.reason}
GPU: ${report.gpu||'скрыт браузером'}`;
  }

  private renderSlots() {
    const host = this.root.querySelector<HTMLElement>("[data-slots]")!;
    host.replaceChildren();
    for (let i = 1; i <= 5; i++) {
      let save: any = null;
      try { save = JSON.parse(localStorage.getItem(KEY + i) || "null"); } catch { /* Corrupt slots stay empty. */ }
      const row = document.createElement("div");
      row.className = "gts-save-slot";
      const label = document.createElement("span");
      label.textContent = save ? "СЛОТ " + i + " · " + new Date(save.savedAt).toLocaleString() : "СЛОТ " + i + " · ПУСТО";
      const saveButton = document.createElement("button");
      saveButton.textContent = "СОХРАНИТЬ";
      saveButton.addEventListener("click", () => {
        const state = this.onSave(i);
        localStorage.setItem(KEY + i, JSON.stringify({ version: 1, savedAt: Date.now(), state }));
        this.renderSlots();
      });
      const loadButton = document.createElement("button");
      loadButton.textContent = "ЗАГРУЗИТЬ";
      loadButton.disabled = !save;
      loadButton.addEventListener("click", () => { if (save) this.onLoad(save.state); });
      row.append(label, saveButton, loadButton);
      host.append(row);
    }
  }

  show() { this.renderSlots(); this.root.classList.remove("hidden"); }
  hide() { this.root.classList.add("hidden"); }
  isOpen() { return !this.root.classList.contains("hidden"); }
  destroy() { this.root.remove(); }
}
