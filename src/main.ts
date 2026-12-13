import "./style.css";
import { installUiAudio } from "./ui/UiAudio";
installUiAudio();
import { GameMenu, type GameSettings } from "./ui/GameMenu";
import type { Engine } from "./core/Engine";

// The landing page must not create a WebGL context, fetch city data or initialise NPCs.
let engine: Engine | null = null;
let settings: GameSettings;
let starting = false;
const menu = new GameMenu(
  () => { void startGame(); },
  value => {
    settings = value;
    engine?.setGraphicsQuality(value.quality);
    engine?.setSensitivity(value.sensitivity);
  }
);

async function startGame() {
  if (starting) return;
  starting = true;
  let timer: number | undefined;
  let expired = false;
  try {
    // Give the browser a paint opportunity before importing/constructing the heavy game.
    await new Promise<void>(resolve => requestAnimationFrame(() => { setTimeout(resolve, 0); }));
    const load = async () => {
      const [{ Engine }, { GtaHud }, { RadioPlayer }] = await Promise.all([
        import("./core/Engine"), import("./ui/GtaHud"), import("./game/RadioPlayer")
      ]);
      engine = new Engine(document.querySelector<HTMLCanvasElement>("#game-canvas")!);
      engine.setGraphicsQuality(settings.quality);
      engine.setSensitivity(settings.sensitivity);
      await engine.loadWorld(message => { if (!expired) menu.setLoading(message); });
      if (expired) return;
      const hudEl = document.querySelector<HTMLDivElement>("#hud")!;
      const hud = new GtaHud(hudEl, type => engine!.requestService(type));
      new RadioPlayer(hudEl);
      hud.setWorld(engine.getMapEdges());
      engine.setUpdateCallback(position => hud.update(position));
    };
    await Promise.race([
      load(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          expired = true;
          reject(new Error("Не удалось загрузить город за 90 секунд. Нажмите «Повторить загрузку»."));
        }, 90000);
      })
    ]);
    menu.hide();
    document.querySelector("#hud")!.classList.remove("hidden");
    engine!.start();
  } catch (error) {
    console.error("GTS world boot failed:", error);
    menu.setError(error instanceof Error ? error.message : "Неизвестная ошибка загрузки города.");
  } finally {
    clearTimeout(timer);
  }
}
