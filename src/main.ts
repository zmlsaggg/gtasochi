import "./style.css";
import { Engine } from "./core/Engine";
import { GtaHud } from "./ui/GtaHud";
import { GameMenu } from "./ui/GameMenu";
import { RadioPlayer } from "./game/RadioPlayer";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas")!;
const loading = document.querySelector<HTMLDivElement>("#loading-screen")!;
const hudEl = document.querySelector<HTMLDivElement>("#hud")!;
const status = document.querySelector<HTMLDivElement>("#loading-status")!;

async function start() {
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

  await engine.loadWorld(message => status.textContent = message);
  hud.setWorld(engine.getMapEdges());
  engine.setUpdateCallback(position => hud.update(position));
  loading.classList.add("fade-out");
  hudEl.classList.remove("hidden");
  menu.setReady();
}
start().catch(error => {
  console.error(error);
  const status = document.querySelector<HTMLDivElement>("#loading-status");
  if (status) status.textContent = "Не удалось запустить 3D-сцену. Проверьте поддержку WebGL и соединение.";
});
