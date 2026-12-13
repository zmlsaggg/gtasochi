import "./style.css";
import { Engine } from "./core/Engine";
import { GtaHud } from "./ui/GtaHud";
import { GameMenu } from "./ui/GameMenu";
import { RadioPlayer } from "./game/RadioPlayer";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas")!;
const loading = document.querySelector<HTMLDivElement>("#loading-screen")!;
const hudEl = document.querySelector<HTMLDivElement>("#hud")!;
const status = document.querySelector<HTMLDivElement>("#loading-status")!;

async function boot() {
  const engine = new Engine(canvas);
  const hud = new GtaHud(hudEl, type => engine.requestService(type));
  new RadioPlayer(hudEl);
  const menu = new GameMenu(
    () => engine.start(),
    settings => {
      engine.setGraphicsQuality(settings.quality);
      engine.setSensitivity(settings.sensitivity);
    }
  );

  try {
    const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("Загрузка города заняла больше 90 секунд. Проверьте соединение и нажмите Retry.")), 90000));
    await Promise.race([engine.loadWorld(message => status.textContent = message), timeout]);
    hud.setWorld(engine.getMapEdges());
    engine.setUpdateCallback(position => hud.update(position));
    loading.classList.add("fade-out");
    hudEl.classList.remove("hidden");
    menu.setReady();
  } catch (error) {
    console.error("GTS world boot failed:", error);
    const message = error instanceof Error ? error.message : "Неизвестная ошибка загрузки города.";
    status.textContent = message;
    menu.setError(message);
  }
}
void boot();
