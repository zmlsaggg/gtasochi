import { renderKeyBindings } from "./KeyboardBindings";

export type GraphicsQuality = "low" | "medium" | "high";
export type GameSettings = {
  quality: GraphicsQuality;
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
  private onStart: () => void;
  private onSettings: (settings: GameSettings) => void;
  private failed = false;
  private loading = false;
  private loadingVideoTimer: number | undefined;

  constructor(onStart: () => void, onSettings: (settings: GameSettings) => void) {
    this.onStart = onStart;
    this.onSettings = onSettings;
    this.settings = this.readSettings();
    this.selectedQuality = this.settings.quality;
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
        </div>
      </div>
      <section class="gts-settings" aria-label="Настройки">
        <header><b>НАСТРОЙКИ</b><button type="button" data-back>НАЗАД</button></header>
        <div class="gts-settings-scroll">
          <section class="gts-setting-section">
            <h3>ИЗОБРАЖЕНИЕ</h3>
            <div class="gts-setting-row">
              <span>КАЧЕСТВО ГРАФИКИ</span>
              <div class="gts-segmented" data-quality>
                <button type="button" data-quality-option="low">НИЗКОЕ</button>
                <button type="button" data-quality-option="medium">СРЕДНЕЕ</button>
                <button type="button" data-quality-option="high">ВЫСОКОЕ</button>
              </div>
            </div>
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
              <span>ЭКСПЕРИМЕНТАЛЬНЫЙ РЕЖИМ ТЕНЕЙ</span><input data-rays type="checkbox">
              <span class="gts-switch-track"></span>
            </label>
            <p class="gts-setting-note">Аппаратная трассировка лучей недоступна в WebGL. Переключатель включает экспериментальный высококачественный режим теней.</p>
            <button type="button" class="gts-secondary-button" data-fullscreen>ВО ВЕСЬ ЭКРАН</button>
            <small data-fullscreen-status></small>
          </section>
          <section class="gts-setting-section">
            <h3>УПРАВЛЕНИЕ</h3>
            <div data-keybindings class="gts-keybindings"></div>
            <p class="gts-setting-note">Нажми на назначенную клавишу и введи новую. Если клавиша уже занята, назначения поменяются местами. ESC отменяет ввод.</p>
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
    this.root.querySelectorAll("[data-back]").forEach(button => button.addEventListener("click", () => this.showPanel(null)));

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
        this.selectedQuality = button.dataset.qualityOption as GraphicsQuality;
        this.root.querySelectorAll("[data-quality-option]").forEach(option =>
          option.classList.toggle("is-active", (option as HTMLButtonElement).dataset.qualityOption === this.selectedQuality));
      });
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
        quality: ["low", "medium", "high"].includes(parsed.quality) ? parsed.quality : "high",
        sensitivity: Number.isFinite(parsed.sensitivity) ? Math.min(2, Math.max(.5, parsed.sensitivity)) : 1,
        musicVolume: Number.isFinite(parsed.musicVolume) ? Math.max(0, Math.min(1, parsed.musicVolume)) : .55,
        sfxVolume: Number.isFinite(parsed.sfxVolume) ? Math.max(0, Math.min(1, parsed.sfxVolume)) : .8,
        rayTracing: parsed.rayTracing === true
      };
    } catch {
      return { quality: "high", sensitivity: 1, musicVolume: .55, sfxVolume: .8, rayTracing: false };
    }
  }

  private startLoadingVideo() {
    const video = document.querySelector<HTMLVideoElement>("#loading-video");
    if (!video || video.dataset.started === "true") return;
    video.dataset.started = "true";
    video.src = `${import.meta.env.BASE_URL}videos/gts-loading.mp4`;
    video.load();
    this.loadingVideoTimer = window.setTimeout(() => {
      void video.play().then(() => document.querySelector("#loading-screen")?.classList.add("video-active")).catch(() => {});
    }, 1200);
  }

  private stopLoadingVideo() {
    if (this.loadingVideoTimer !== undefined) clearTimeout(this.loadingVideoTimer);
    const video = document.querySelector<HTMLVideoElement>("#loading-video");
    if (video) { video.pause(); video.currentTime = 0; }
    document.querySelector("#loading-screen")?.classList.remove("video-active");
  }

  setLoading(message: string) {
    this.loading = true;
    this.failed = false;
    this.startButton.disabled = true;
    this.startButton.textContent = "ЗАГРУЖАЕМ ГОРОД…";
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent = message;
    document.querySelector("#loading-screen")?.classList.remove("hidden");
    const status = document.querySelector<HTMLElement>("#loading-status");
    if (status) status.textContent = message;
    document.querySelector<HTMLButtonElement>("#loading-retry")?.classList.add("hidden");
    if (message.includes("Архив распакован") || message.includes("Стартовый район готов")) this.startLoadingVideo();
  }

  hide() {
    this.root.classList.remove("open");
    document.querySelector("#loading-screen")?.classList.add("hidden");
    this.stopLoadingVideo();
  }

  setReady() {
    this.loading = false;
    this.failed = false;
    this.root.querySelector<HTMLElement>("[data-load-error]")!.textContent = "";
    this.startButton.disabled = false;
    this.startButton.textContent = "НАЧАТЬ ИГРУ";
    document.querySelector("#loading-screen")?.classList.add("hidden");
    this.stopLoadingVideo();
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
    this.stopLoadingVideo();
  }

  private showPanel(selector: string | null) {
    this.root.querySelector(".gts-settings")!.classList.toggle("visible", selector === ".gts-settings");
    this.root.querySelector(".gts-credits")!.classList.toggle("visible", selector === ".gts-credits");
    this.root.querySelector(".gts-menu-main")!.classList.toggle("panel-open", selector !== null);
  }

  destroy() {
    this.stopLoadingVideo();
    this.root.remove();
  }
}
