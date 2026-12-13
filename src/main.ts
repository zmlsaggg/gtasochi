import "./style.css";
import { Engine } from "./core/Engine";
import { GtaHud } from "./ui/GtaHud";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas")!;
const loading = document.querySelector<HTMLDivElement>("#loading-screen")!;
const hudEl = document.querySelector<HTMLDivElement>("#hud")!;
const status = document.querySelector<HTMLDivElement>("#loading-status")!;

async function start() {
  const engine = new Engine(canvas);
  const hud = new GtaHud(hudEl, type => engine.requestService(type));
  await engine.loadWorld(message => status.textContent = message);
  hud.setWorld(engine.getMapEdges());
  loading.classList.add("fade-out");
  hudEl.classList.remove("hidden");
  engine.setUpdateCallback(position => hud.update(position));
  engine.start();
}
start().catch(error => {
  console.error(error);
  status.textContent = "Не удалось запустить 3D-сцену. Проверьте поддержку WebGL.";
});
