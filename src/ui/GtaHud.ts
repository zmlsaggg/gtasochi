import type { GameHudState } from "../core/Engine";
import { getActionKeyLabel } from "./KeyboardBindings";

const ORIGIN_LAT = 43.5815;
const ORIGIN_LON = 39.73;
const METRES_PER_DEGREE_LON = 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180);
type MapEdge = { pts: [number, number][]; kind?: string; name?: string | null };

export class GtaHud {
  private district: HTMLElement;
  private coords: HTMLElement;
  private speed: HTMLElement;
  private wanted: HTMLElement;
  private wantedMessage: HTMLElement;
  private population: HTMLElement;
  private street: HTMLElement;
  private money: HTMLElement;
  private walletHint: HTMLElement;
  private mini: HTMLCanvasElement;
  private full: HTMLCanvasElement;
  private mapPanel: HTMLElement;
  private phone: HTMLElement;
  private numberInput: HTMLInputElement;
  private callResult: HTMLElement;
  private lastServiceStatus = "";
  private tutorial: HTMLElement;
  private edges: MapEdge[] = [];
  private miniBase = document.createElement("canvas");
  private fullBase = document.createElement("canvas");
  private bounds = { minX:0, minY:0, maxX:1, maxY:1 };
  private onCall: (type:"police"|"ambulance"|"fire"|"taxi") => {ok:boolean;message:string};

  constructor(root: HTMLElement, onCall: (type:"police"|"ambulance"|"fire"|"taxi") => {ok:boolean;message:string}) {
    this.onCall = onCall;
    this.district = root.querySelector("#district")!;
    this.coords = root.querySelector("#coordinates")!;
    this.speed = root.querySelector("#speed")!;
    this.wanted = root.querySelector("#wanted")!;
    this.wantedMessage = root.querySelector("#wanted-message")!;
    this.population = root.querySelector("#population")!;
    this.street = root.querySelector("#street-name")!;
    this.money = document.createElement("div"); this.money.className = "gts-money"; this.money.textContent = "$250"; root.append(this.money);
    this.walletHint = document.createElement("div"); this.walletHint.className = "gts-wallet-hint"; this.walletHint.textContent = "E · ПОДОБРАТЬ КОШЕЛЁК"; root.append(this.walletHint);

    this.tutorial = document.createElement("aside");
    this.tutorial.className = "gts-tutorial";
    this.tutorial.innerHTML = '<div class="gts-tutorial-card"><span class="gts-tutorial-kicker">ПЕРВЫЕ ШАГИ</span><p data-tutorial-text></p><button type="button" data-tutorial-dismiss>ПОНЯТНО</button></div>';
    root.append(this.tutorial);
    this.tutorial.querySelector("[data-tutorial-dismiss]")!.addEventListener("click", () => {
      try { localStorage.setItem("gts-tutorial-seen-v1", "1"); } catch { /* Tutorial may still be dismissed for this session. */ }
      this.tutorial.classList.remove("visible");
    });
    let tutorialSeen = false;
    try { tutorialSeen = localStorage.getItem("gts-tutorial-seen-v1") === "1"; } catch { tutorialSeen = false; }
    if (!tutorialSeen) this.showTutorial("vehicle");
    addEventListener("gts-player-mode", this.onPlayerMode as EventListener);

    this.mini = document.createElement("canvas");
    this.mini.className = "gts-minimap";
    this.mini.width = this.mini.height = 220;
    root.append(this.mini);

    this.mapPanel = document.createElement("section");
    this.mapPanel.className = "gts-map-panel";
    this.mapPanel.innerHTML = '<header>СОЧИ <span>КАРТА ГОРОДА · M — ЗАКРЫТЬ</span></header><canvas class="gts-full-map" width="1200" height="900"></canvas>';
    root.append(this.mapPanel);
    this.full = this.mapPanel.querySelector("canvas")!;

    this.phone = document.createElement("section");
    this.phone.className = "gts-phone";
    this.phone.innerHTML = '<header>МОБИЛЬНЫЙ ТЕЛЕФОН <button data-close>×</button></header><div class="gts-phone-time">SOCHI · MOBILE NETWORK</div><div class="gts-contacts"><button data-service="police"><b>102</b><span>Полиция</span></button><button data-service="ambulance"><b>103</b><span>Скорая помощь</span></button><button data-service="fire"><b>101</b><span>Пожарная служба</span></button><button data-service="taxi"><b>555-0101</b><span>Такси</span></button></div><div class="gts-dial"><input inputmode="numeric" placeholder="Набрать номер" maxlength="12"><button data-dial>ВЫЗОВ</button></div><p class="gts-call-result">Контакты города</p>';
    root.append(this.phone);
    this.numberInput = this.phone.querySelector("input")!;
    this.callResult = this.phone.querySelector(".gts-call-result")!;
    this.phone.querySelector("[data-close]")!.addEventListener("click",()=>this.togglePhone(false));
    this.phone.querySelectorAll<HTMLButtonElement>("[data-service]").forEach(button=>button.addEventListener("click",()=>this.call(button.dataset.service as "police"|"ambulance"|"fire"|"taxi")));
    this.phone.querySelector("[data-dial]")!.addEventListener("click",()=>this.dial());
    this.numberInput.addEventListener("keydown",event=>{if(event.key==="Enter")this.dial();});
    addEventListener("keydown",this.onKey);
  }

  private showTutorial(mode: "vehicle" | "foot") {
    let dismissed = false;
    try { dismissed = localStorage.getItem("gts-tutorial-seen-v1") === "1"; } catch { dismissed = false; }
    if (dismissed) return;
    const text = this.tutorial.querySelector<HTMLElement>("[data-tutorial-text]")!;
    if (mode === "vehicle") {
      text.textContent = `${getActionKeyLabel("forward")} / ${getActionKeyLabel("backward")} — газ и тормоз · ${getActionKeyLabel("left")} / ${getActionKeyLabel("right")} — руль · ${getActionKeyLabel("handbrake")} — ручник · ${getActionKeyLabel("enterExit")} — выйти из машины.`;
    } else {
      text.textContent = `${getActionKeyLabel("forward")} / ${getActionKeyLabel("backward")} — движение · ${getActionKeyLabel("left")} / ${getActionKeyLabel("right")} — поворот · ${getActionKeyLabel("sprint")} — бег · зажми ЛКМ и двигай мышь, чтобы вращать камеру. Подойди к машине и нажми ${getActionKeyLabel("enterExit")}, чтобы сесть.`;
    }
    this.tutorial.classList.add("visible");
  }

  private onPlayerMode = (event: CustomEvent<{ mode: "vehicle" | "foot" }>) => {
    this.showTutorial(event.detail.mode);
  };

  private onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.code === "KeyM") this.mapPanel.classList.toggle("open");
    if (event.code === "KeyP") this.togglePhone();
    if (event.code === "Escape") { this.mapPanel.classList.remove("open"); this.togglePhone(false); }
  };

  setWorld(edges: MapEdge[]) {
    this.edges = edges;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const edge of edges) for(const [x,y] of edge.pts) {
      minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
    }
    this.bounds={minX,minY,maxX:Math.max(maxX,minX+1),maxY:Math.max(maxY,minY+1)};
    this.drawMap(this.full, null, true);
    this.drawMap(this.mini, null, false);
    this.fullBase.width=this.full.width; this.fullBase.height=this.full.height;
    this.miniBase.width=this.mini.width; this.miniBase.height=this.mini.height;
    this.fullBase.getContext("2d")?.drawImage(this.full,0,0);
    this.miniBase.getContext("2d")?.drawImage(this.mini,0,0);
  }

  private togglePhone(force?:boolean) {
    this.phone.classList.toggle("open",force ?? !this.phone.classList.contains("open"));
    if(this.phone.classList.contains("open")) this.numberInput.focus();
  }

  private call(type:"police"|"ambulance"|"fire"|"taxi") {
    const result=this.onCall(type);
    this.callResult.textContent=result.message;
    this.callResult.classList.toggle("error",!result.ok);
  }

  private dial() {
    const number=this.numberInput.value.replace(/[^0-9]/g,"");
    const type=number==="102"?"police":number==="103"?"ambulance":number==="101"?"fire":number==="5550101"?"taxi":null;
    if(!type){this.callResult.textContent="Номер не найден в контактах";this.callResult.classList.add("error");return;}
    this.call(type);
  }

  private drawMap(canvas:HTMLCanvasElement,position:GameHudState|null,full:boolean) {
    const ctx=canvas.getContext("2d"); if(!ctx)return;
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#101b20";ctx.fillRect(0,0,w,h);
    const pad=full?34:14, bw=this.bounds.maxX-this.bounds.minX,bh=this.bounds.maxY-this.bounds.minY;
    const scale=Math.min((w-pad*2)/bw,(h-pad*2)/bh);
    const ox=(w-bw*scale)/2-this.bounds.minX*scale,oy=(h-bh*scale)/2+this.bounds.maxY*scale;
    ctx.lineCap="round";ctx.lineJoin="round";
    for(const edge of this.edges){
      if(edge.pts.length<2)continue;
      ctx.beginPath();
      edge.pts.forEach(([x,y],i)=>{const px=ox+x*scale,py=oy-y*scale;i?ctx.lineTo(px,py):ctx.moveTo(px,py)});
      ctx.strokeStyle=edge.kind==="motorway"||edge.kind==="trunk"?"#d5a85c":edge.kind==="primary"||edge.kind==="secondary"?"#9aa9a5":"#586a70";
      ctx.lineWidth=full?(edge.kind==="motorway"?5:edge.kind==="primary"?3:1.5):1.2;
      ctx.stroke();
    }
    if(position){
      const x=ox+position.x*scale,y=oy+position.z*-1*scale;
      ctx.fillStyle="#f5d16e";ctx.beginPath();ctx.arc(x,y,full?8:5,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#fff";ctx.lineWidth=full?3:2;ctx.stroke();
    }
  }

  private drawPlayer(canvas:HTMLCanvasElement,base:HTMLCanvasElement,position:GameHudState,full:boolean) {
    const ctx=canvas.getContext("2d"); if(!ctx)return;
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.drawImage(base,0,0);
    const pad=full?34:14,bw=this.bounds.maxX-this.bounds.minX,bh=this.bounds.maxY-this.bounds.minY;
    const scale=Math.min((w-pad*2)/bw,(h-pad*2)/bh);
    const ox=(w-bw*scale)/2-this.bounds.minX*scale,oy=(h-bh*scale)/2+this.bounds.maxY*scale;
    const x=ox+position.x*scale,y=oy+position.z*scale;
    ctx.fillStyle="#f5d16e";ctx.beginPath();ctx.arc(x,y,full?8:5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fff";ctx.lineWidth=full?3:2;ctx.stroke();
  }

  update(position: GameHudState) {
    const latitude = ORIGIN_LAT - position.z / 111320;
    const longitude = ORIGIN_LON + position.x / METRES_PER_DEGREE_LON;
    if (latitude > 43.84) this.district.textContent = "ЛАЗАРЕВСКОЕ";
    else if (latitude > 43.68) this.district.textContent = "ЛОО • ВАРДАНЕ";
    else if (latitude > 43.62 && longitude < 39.7) this.district.textContent = "ДАГОМЫС";
    else if (longitude > 39.9 || latitude < 43.47) this.district.textContent = "АДЛЕР • ИМЕРЕТИНКА";
    else if (longitude > 39.82) this.district.textContent = "ХОСТА • КУДЕПСТА";
    else if (longitude < 39.68) this.district.textContent = "МАМАЙКА";
    else if (longitude > 39.75) this.district.textContent = "СВЕТЛАНА • МАЦЕСТА";
    else this.district.textContent = "ЦЕНТРАЛЬНЫЙ СОЧИ";
    this.coords.textContent = `${latitude.toFixed(4)}° N  ${longitude.toFixed(4)}° E`;
    this.speed.textContent = String(position.speedKmh);
    this.money.textContent = `${Math.max(0, position.cash ?? 0).toLocaleString("ru-RU")}`;
    this.walletHint.textContent = position.nearbyWallet ? "E · PICK UP WALLET" : position.isOnFoot && position.nearVehicle ? "E · ENTER VEHICLE · DRAG MOUSE TO LOOK" : position.isOnFoot ? "WASD · WALK  /  SHIFT · RUN  /  DRAG MOUSE TO LOOK" : "E · EXIT VEHICLE";
    this.walletHint.classList.toggle("visible", !!position.nearbyWallet || !!position.isOnFoot);
    this.wanted.textContent = "★".repeat(position.stars) + "☆".repeat(5 - position.stars);
    this.wantedMessage.textContent = position.message;
    this.population.textContent = `${position.cars} CARS · ${position.peds} PEOPLE`;
    this.street.textContent = position.roadName || (position.drifting ? "DRIFTING" : "СОЧИ");
    if (position.serviceStatus && position.serviceStatus !== this.lastServiceStatus) {
      this.lastServiceStatus = position.serviceStatus;
      this.callResult.textContent = position.serviceStatus;
    }
    if (position.drifting && position.roadName) this.street.textContent += " · DRIFT";
    this.drawPlayer(this.mini,this.miniBase,position,false);
    if(this.mapPanel.classList.contains("open"))this.drawPlayer(this.full,this.fullBase,position,true);
  }

  destroy(){removeEventListener("keydown",this.onKey);}
}
