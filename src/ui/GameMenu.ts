import {normalizeFPSLimit,fpsOptions} from '../render/frame-pacer.js';
import {detectAutoQuality,QUALITY_NAMES} from "../render/graphics-presets.js";
import { renderKeyBindings } from "./KeyboardBindings";

export type GraphicsQuality = "minimum" | "low" | "medium" | "high" | "maximum";
export type GameSettings = {
  quality: GraphicsQuality;
  automatic?:boolean;
  fpsLimit?:number;
  sensitivity: number;
  musicVolume: number;
  sfxVolume: number;
  rayTracing: boolean;
};
const STORAGE_KEY = "gts-settings-v1";

export class GameMenu {
  private root: HTMLElement;
  private startButton: HTMLButtonElement;
  private settings: GameSettings;
  private selectedQuality: GraphicsQuality;
  private automatic=false;
  private onStart: () => void;
  private onSettings: (settings: GameSettings) => void;
  private failed = false;
  private loading = false;

  constructor(onStart: () => void, onSettings: (settings: GameSettings) => void) {
    this.onStart = onStart;
    this.onSettings = onSettings;
    this.settings = this.readSettings();
    this.selectedQuality = this.settings.quality;
    this.automatic=this.settings.automatic??false;
    this.root = document.createElement("section");
    this.root.className = "gts-menu open";
    this.root.innerHTML = `
      <div class="gts-menu-grain"></div>
      <div class="gts-menu-main">
        <h1>GRAND THEFT <em>SOCHI</em></h1>
        <div data-load-error class="gts-load-error" role="alert"></div>
        <div class="gts-menu-actions">
          <button data-start>НАЧАТЬ ИГРУ</button>
          <button data-settings>НАСТРОЙКИ</button>
          <button data-credits>АВТОРЫ И ЛИЦЕНЗИИ</button>
          <button data-trailer>ТРЕЙЛЕР</button>
        </div>
      </div>
      <section class="gts-trailer" role="dialog" aria-modal="true" aria-label="Трейлер Grand Theft Sochi">
        <div class="gts-trailer-card">
          <header><span>GTS · ОФИЦИАЛЬНО НЕОФИЦИАЛЬНЫЙ ТРЕЙЛЕР</span><button type="button" data-trailer-close>ЗАКРЫТЬ</button></header>
          <video data-trailer-video playsinline controls preload="none"></video>
          <p data-trailer-note>Бюджет трейлера ушёл на один квартал и половину пальмы.</p>
          <div class="gts-trailer-credit"><span>ИСТОЧНИК ТРЕЙЛЕРА</span><a href="https://t.me/vokrugtech/10581" target="_blank" rel="noopener noreferrer">@vokrugtech · Telegram</a></div>
        </div>
      </section>
      <section class="gts-settings" aria-label="Настройки">
        <header><b>НАСТРОЙКИ</b><button type="button" data-back>НАЗАД</button></header>
        <div class="gts-settings-scroll">
          <section class="gts-setting-section">
            <h3>ИЗОБРАЖЕНИЕ</h3>
            <div class="gts-setting-row">
              <span>КАЧЕСТВО ГРАФИКИ</span>
              <div class="gts-segmented" data-quality>
                <button type="button" data-quality-option="minimum">МИНИМАЛЬНАЯ</button>
                <button type="button" data-quality-option="low">НИЗКОЕ</button>
                <button type="button" data-quality-option="medium">СРЕДНЕЕ</button>
                <button type="button" data-quality-option="high">ВЫСОКОЕ</button>
                <button type="button" data-quality-option="maximum">МАКСИМАЛЬНАЯ</button>
                <button type="button" data-auto-quality>АВТО</button>
              </div>
            </div>
            <p class="gts-auto-note">АВТО: предварительная оценка устройства. GPU проверяется после Start, затем — реальное время кадров. Четыре потока CPU не означают слабую видеокарту.</p>
            <label class="gts-setting"><span>ЛИМИТ FPS</span><select data-fps-limit>${fpsOptions()}</select></label>
            <p>Без ограничения: каждый доступный кадр браузера. 500–1000 FPS возможны только при соответствующей частоте браузера, дисплея и мощности устройства.</p>
            <label class="gts-setting-row gts-range-row">
              <span>ЧУВСТВИТЕЛЬНОСТЬ КАМЕРЫ</span><output data-sensitivity-value>1.00×</output>
              <input data-sensitivity type="range" min=".5" max="2" step=".05">
            </label>
            <label class="gts-setting-row gts-range-row">
              <span>ГРОМКОСТЬ МУЗЫКИ</span><output data-music-value>55%</output>
              <input data-music type="range" min="0" max="1" step=".01">
            </label>
            <label class="gts-setting-row gts-range-row">
              <span>ГРОМКОСТЬ ЗВУКОВ</span><output data-sfx-value>80%</output>
              <input data-sfx type="range" min="0" max="1" step=".01">
            </label>
            <label class="gts-setting-toggle">
              <span>ЭКРАННАЯ ТРАССИРОВКА ОТРАЖЕНИЙ · SSR</span><input data-rays type="checkbox">
              <span class="gts-switch-track"></span>
            </label>
            <button type="button" class="gts-secondary-button" data-fullscreen>ВО ВЕСЬ ЭКРАН</button>
            <small data-fullscreen-status></small>
          </section>
          <section class="gts-setting-section">
            <h3>УПРАВЛЕНИЕ</h3>
            <div data-keybindings class="gts-keybindings"></div>
          </section>
        </div>
        <footer><button type="button" data-apply>СОХРАНИТЬ И ПРИМЕНИТЬ</button></footer>
      </section>
      <section class="gts-credits" aria-label="Авторы и лицензии">
        <header><b>АВТОРЫ И ЛИЦЕНЗИИ</b><button type="button" data-back>НАЗАД</button></header>
        <p>Разработка: <a href="https://github.com/zmlsaggg" target="_blank" rel="noreferrer">zmlsaggg · GitHub</a></p>
        <p>Карта: OpenStreetMap contributors · Terrain: Mapzen/Tilezen.</p>
        <p>Архитектура: процедурные здания по контурам OSM. Оружейные GLB: Vinish.Dev, CC BY 4.0. Радиокаталог: Radio Browser.</p>
      </section>`;
    document.querySelector("#game-root")?.append(this.root);

    this.startButton = this.root.querySelector<HTMLButtonElement>("[data-start]")!;
    this.startButton.addEventListener("click", () => {
      if (this.loading) return;
      if (this.failed) { location.reload(); return; }
      this.setLoading("Подготавливаем игру…");
      this.onStart();
    });
    document.querySelector<HTMLButtonElement>("#loading-retry")?.addEventListener("click", () => location.reload());
    this.root.querySelector("[data-settings]")!.addEventListener("click", () => this.showPanel(".gts-settings"));
    this.root.querySelector("[data-credits]")!.addEventListener("click", () => this.showPanel(".gts-credits"));
    this.root.querySelector("[data-trailer]")!.addEventListener("click", () => this.openTrailer());
    this.root.querySelector("[data-trailer-close]")!.addEventListener("click", () => this.closeTrailer());
    document.addEventListener("keydown", this.onTrailerKeyDown);
    this.root.querySelectorAll("[data-back]").forEach(button => button.addEventListener("click", () => this.showPanel(null)));

    const fps=this.root.querySelector<HTMLSelectElement>('[data-fps-limit]')!;fps.value=String(normalizeFPSLimit(this.settings.fpsLimit));
    const sensitivity = this.root.querySelector<HTMLInputElement>("[data-sensitivity]")!;
    const sensitivityOut = this.root.querySelector<HTMLOutputElement>("[data-sensitivity-value]")!;
    const music = this.root.querySelector<HTMLInputElement>("[data-music]")!;
    const sfx = this.root.querySelector<HTMLInputElement>("[data-sfx]")!;
    const rays = this.root.querySelector<HTMLInputElement>("[data-rays]")!;
    const musicOut = this.root.querySelector<HTMLOutputElement>("[data-music-value]")!;
    const sfxOut = this.root.querySelector<HTMLOutputElement>("[data-sfx-value]")!;
    music.value = String(this.settings.musicVolume);
    sfx.value = String(this.settings.sfxVolume);
    rays.checked = this.settings.rayTracing;
    rays.addEventListener("change",()=>{this.automatic=false;});
    musicOut.value = Math.round(this.settings.musicVolume * 100) + "%";
    sfxOut.value = Math.round(this.settings.sfxVolume * 100) + "%";
    music.addEventListener("input", () => musicOut.value = Math.round(Number(music.value) * 100) + "%");
    sfx.addEventListener("input", () => sfxOut.value = Math.round(Number(sfx.value) * 100) + "%");
    sensitivity.value = String(this.settings.sensitivity);
    sensitivityOut.value = this.settings.sensitivity.toFixed(2) + "×";
    sensitivity.addEventListener("input", () => sensitivityOut.value = Number(sensitivity.value).toFixed(2) + "×");

    this.root.querySelectorAll<HTMLButtonElement>("[data-quality-option]").forEach(button => {
      button.classList.toggle("is-active", button.dataset.qualityOption === this.selectedQuality);
      button.addEventListener("click", () => {
        this.automatic=false;
        this.selectedQuality = button.dataset.qualityOption as GraphicsQuality;
        rays.checked=this.selectedQuality==="maximum";
        this.root.querySelectorAll("[data-quality-option]").forEach(option =>
          option.classList.toggle("is-active", (option as HTMLButtonElement).dataset.qualityOption === this.selectedQuality));
      });
    });
    this.root.querySelector('[data-auto-quality]')!.addEventListener('click',()=>{
      this.automatic=true;this.selectedQuality=detectAutoQuality();rays.checked=false;
      this.root.querySelectorAll<HTMLButtonElement>('[data-quality-option]').forEach(b=>b.classList.toggle('is-active',b.dataset.qualityOption===this.selectedQuality));
    });
    renderKeyBindings(this.root.querySelector<HTMLElement>("[data-keybindings]")!);

    const fullscreen = this.root.querySelector<HTMLButtonElement>("[data-fullscreen]")!;
    const fullscreenStatus = this.root.querySelector<HTMLElement>("[data-fullscreen-status]")!;
    const syncFullscreen = () => {
      const active = !!document.fullscreenElement;
      fullscreen.textContent = active ? "ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА" : "ВО ВЕСЬ ЭКРАН";
      fullscreenStatus.textContent = active ? "Полноэкранный режим включён" : "";
    };
    fullscreen.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        fullscreenStatus.textContent = "Этот браузер не разрешил полноэкранный режим.";
        return;
      }
      syncFullscreen();
    });
    document.addEventListener("fullscreenchange", syncFullscreen);
    syncFullscreen();

    this.root.querySelector("[data-apply]")!.addEventListener("click", () => {
      this.settings = {
        quality: this.selectedQuality,
        automatic:this.automatic,
        fpsLimit:normalizeFPSLimit(Number(fps.value)),
        sensitivity: Number(sensitivity.value),
        musicVolume: Number(music.value),
        sfxVolume: Number(sfx.value),
        rayTracing: rays.checked
      };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings)); } catch (error) { console.warn("Could not save settings", error); }
      this.onSettings(this.settings);
      this.showPanel(null);
    });
    this.onSettings(this.settings);
  }

  private readSettings(): GameSettings {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        fpsLimit:normalizeFPSLimit(parsed.fpsLimit),
        automatic:parsed.automatic===true||!QUALITY_NAMES.includes(parsed.quality),
        quality: QUALITY_NAMES.includes(parsed.quality) ? parsed.quality : detectAutoQuality(),
        sensitivity: Number.isFinite(parsed.sensitivity) ? Math.min(2, Math.max(.5, parsed.sensitivity)) : 1,
        musicVolume: Number.isFinite(parsed.musicVolume) ? Math.max(0, Math.min(1, parsed.musicVolume)) : .55,
        sfxVolume: Number.isFinite(parsed.sfxVolume) ? Math.max(0, Math.min(1, parsed.sfxVolume)) : .8,
        rayTracing: parsed.rayTracing === true
      };
    } catch {
      return { fpsLimit:0, automatic:true, quality: detectAutoQuality(), sensitivity: 1, musicVolume: .55, sfxVolume: .8, rayTracing: false };
    }
  }

  private openTrailer() {
    const panel = this.root.querySelector<HTMLElement>(".gts-trailer")!;
    const video = this.root.querySelector<HTMLVideoElement>("[data-trailer-video]")!;
    const note = this.root.querySelector<HTMLElement>("[data-trailer-note]")!;
    this.showPanel(".gts-trailer");
    if (!video.src) {
      video.src = `${import.meta.env.BASE_URL}videos/gts-loading.mp4`;
      video.load();
    }
    void video.play().then(() => {
      note.textContent = "Реальность может не совпадать с представленным районом.";
    }).catch(() => {
      note.textContent = "Нажми ▶ в плеере, чтобы запустить трейлер.";
    });
    panel.focus?.();
  }

  private closeTrailer() {
    const video = this.root.querySelector<HTMLVideoElement>("[data-trailer-video]");
    if (video) {
      video.pause();
      try { video.currentTime = 0; } catch { /* Metadata may not have loaded yet. */ }
    }
    this.showPanel(null);
  }

  private onTrailerKeyDown = (event: KeyboardEvent) => {
    if (event.code === "Escape" && this.root.querySelector(".gts-trailer.visible")) {
      event.preventDefault();
      event.stopPropagation();
      this.closeTrailer();
    }
  };

  private loadingPercent=0;
  setLoading(message: string, percent?: number) {
    if(percent!==undefined)this.loadingPercent=Math.max(this.loadingPercent,Math.min(100,Math.max(0,percent)));
    const bar=document.querySelector<HTMLElement>("#loading-progress");
    if(bar){bar.style.width=`${this.loadingPercent}%`;bar.parentElement?.setAttribute("aria-valuenow",String(Math.floor(this.loadingPercent)));}
    const number=document.querySelector("#loading-percent");if(number)number.textContent=`${Math.floor(this.loadingPercent)}%`;
    this.loading = true;
    this.failed = false;
    this.startButton.disabled = true;
    this.startButton.textContent = "ЗАГРУЖАЕМ ГОРОД…";
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent = message;
    document.querySelector("#loading-screen")?.classList.remove("hidden");
    const status = document.querySelector<HTMLElement>("#loading-status");
    if (status) status.textContent = message;
    document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.add("hidden");
  }

  hide() {
    this.root.classList.remove("open");
    document.querySelector("#loading-screen")?.classList.add("hidden");
  }

  setReady() {
    this.loading = false;
    this.failed = false;
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent = "";
    this.startButton.disabled = false;
    this.startButton.textContent = "НАЧАТЬ ИГРУ";
    document.querySelector("#loading-screen")?.classList.add("hidden");
  }

  setError(message: string) {
    this.loading = false;
    this.failed = true;
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent = message;
    this.startButton.disabled = false;
    this.startButton.textContent = "ПОВТОРИТЬ ЗАГРУЗКУ";
    const status = document.querySelector<HTMLElement>("#loading-status");
    if (status) status.textContent = message;
    document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.remove("hidden");
  }

  private showPanel(selector: string | null) {
    this.root.querySelector(".gts-settings")!.classList.toggle("visible", selector === ".gts-settings");
    this.root.querySelector(".gts-credits")!.classList.toggle("visible", selector === ".gts-credits");
    this.root.querySelector(".gts-trailer")!.classList.toggle("visible", selector === ".gts-trailer");
    this.root.querySelector(".gts-menu-main")!.classList.toggle("panel-open", selector !== null);
  }

  destroy() {
    document.removeEventListener("keydown", this.onTrailerKeyDown);
    const video = this.root.querySelector<HTMLVideoElement>("[data-trailer-video]");
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); }
    this.root.remove();
  }
}
