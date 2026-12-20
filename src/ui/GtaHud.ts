import {POI_STYLES} from "../world/map-poi.js";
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
  private clock=document.createElement("div");
  private street: HTMLElement;
  private money: HTMLElement;
  private vitals=document.createElement("section");
  private death=document.createElement("div");
  private lastCash:number|null=null;
  private walletHint: HTMLElement;
  private mini: HTMLCanvasElement;
  private full: HTMLCanvasElement;
  private mapPanel: HTMLElement;
  private phone: HTMLElement;
  private phoneClock: HTMLElement;
  private phoneDate: HTMLElement;
  private numberInput: HTMLInputElement;
  private callResult: HTMLElement;
  private lastServiceStatus = "";
  private tutorial: HTMLElement;
  private edges: MapEdge[] = [];
  private mapProvider:()=>{pois:any[];buildings:any[];route?:number[][]}=()=>({pois:[],buildings:[]});
  private localCells=new Map<string,Set<MapEdge>>();
  private lastMini=0;
  setMapProvider(provider:()=>{pois:any[];buildings:any[];route?:number[][]}){this.mapProvider=provider;}

  private miniBase = document.createElement("canvas");
  private fullBase = document.createElement("canvas");
  private bounds = { minX:0, minY:0, maxX:1, maxY:1 };
  private onCall: (type:"police"|"ambulance"|"fire"|"taxi") => {ok:boolean;message:string};
  private onPhoneVisibility: (open:boolean) => void;

  constructor(root: HTMLElement, onCall: (type:"police"|"ambulance"|"fire"|"taxi") => {ok:boolean;message:string}, onPhoneVisibility: (open:boolean) => void = () => {}) {
    this.onCall = onCall;
    this.onPhoneVisibility = onPhoneVisibility;
    this.district = root.querySelector("#district")!;
    this.coords = root.querySelector("#coordinates")!;
    this.speed = root.querySelector("#speed")!;
    this.wanted = root.querySelector("#wanted")!;
    this.wantedMessage = root.querySelector("#wanted-message")!;
    this.clock.className="gts-game-clock";root.append(this.clock);
    this.street = root.querySelector("#street-name")!;
    this.money = document.createElement("div"); this.money.className = "gts-money"; this.money.textContent = "250 РУБ."; root.append(this.money);
    this.vitals.className='gts-vitals';this.vitals.innerHTML='<label>♥ ЗДОРОВЬЕ <output data-health>100</output><meter data-health-meter min="0" max="100" value="100"></meter></label><label>◈ БРОНЯ <output data-armor>0</output><meter data-armor-meter min="0" max="100" value="0"></meter></label><label>ϟ ВЫНОСЛИВОСТЬ <meter data-stamina-meter min="0" max="100" value="100"></meter></label>';root.append(this.vitals);
    this.death.className='gts-death';this.death.innerHTML='<strong>ВЫ ПОГИБЛИ</strong><span>Возвращение к точке старта · лечение −100 РУБ.</span>';root.append(this.death);
    this.walletHint = document.createElement("div"); this.walletHint.className = "gts-wallet-hint"; this.walletHint.textContent = "F · ПОДОБРАТЬ КОШЕЛЁК"; root.append(this.walletHint);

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
    this.mapPanel.innerHTML = '<header>СОЧИ <span>КАРТА ГОРОДА · M — ЗАКРЫТЬ</span></header><label>Объекты: <select data-poi-filter aria-label="Фильтр объектов карты"><option value="all">Все</option><option value="clothes">Магазины одежды</option><option value="barber">Парикмахерские</option></select></label><canvas class="gts-full-map" width="1200" height="900"></canvas><p class="gts-map-legend">♫ Клуб · ♧ Одежда · ✂ Парикмахерская · S Продукты · M ТЦ · A Автосалон · ● Кафе<br>Одежда и парикмахерские — OSM по городу; остальные — загруженные кварталы</p>';
    root.append(this.mapPanel);
    this.full = this.mapPanel.querySelector("canvas")!;

    this.phone = document.createElement("section");
    this.phone.className = "gts-phone";
    this.phone.setAttribute("aria-label", "Смартфон персонажа");
    this.phone.innerHTML = '<div class="gts-phone-stage"><div class="gts-phone-device"><div class="gts-phone-depth" aria-hidden="true"></div><span class="gts-phone-side-key gts-phone-side-key-left"></span><span class="gts-phone-side-key gts-phone-side-key-right"></span><div class="gts-phone-frame"><div class="gts-phone-screen"><div class="gts-ios-wallpaper"></div><div class="gts-ios-statusbar"><span data-phone-clock>09:41</span><span class="gts-ios-status-icons">5G&nbsp; ▮▮▮</span></div><div class="gts-ios-dynamic-island" aria-hidden="true"></div><main class="gts-ios-home-view active"><div class="gts-ios-widget"><span class="gts-ios-widget-kicker">SOCHI · MOBILE</span><span class="gts-ios-widget-date" data-phone-date></span><strong>СОЧИ</strong><small>СЕТЬ ДОСТУПНА · LTE</small></div><div class="gts-ios-app-grid"><button type="button" data-app="dialer"><span class="gts-ios-app-icon gts-ios-icon-phone">☎</span><small>Телефон</small></button><button type="button" data-app="contacts"><span class="gts-ios-app-icon gts-ios-icon-contacts">♙</span><small>Контакты</small></button><button type="button" data-app="map"><span class="gts-ios-app-icon gts-ios-icon-map">⌖</span><small>Карты</small></button><button type="button" data-app="info"><span class="gts-ios-app-icon gts-ios-icon-info">◉</span><small>Настройки</small></button></div><div class="gts-ios-dock"><button type="button" data-app="dialer" aria-label="Телефон"><span class="gts-ios-app-icon gts-ios-icon-phone">☎</span></button><button type="button" data-app="contacts" aria-label="Контакты"><span class="gts-ios-app-icon gts-ios-icon-contacts">♙</span></button><button type="button" data-app="map" aria-label="Карты"><span class="gts-ios-app-icon gts-ios-icon-map">⌖</span></button></div></main><section class="gts-ios-app-view" data-phone-app="dialer"><header class="gts-ios-app-header"><button type="button" data-phone-home aria-label="Домой">‹</button><b>Телефон</b><span>SOCHI MOBILE</span></header><div class="gts-ios-dialer"><input inputmode="numeric" autocomplete="off" placeholder="Набрать номер" maxlength="12" aria-label="Набрать номер"><div class="gts-ios-keypad"><button type="button" data-digit="1">1<small>&nbsp;</small></button><button type="button" data-digit="2">2<small>ABC</small></button><button type="button" data-digit="3">3<small>DEF</small></button><button type="button" data-digit="4">4<small>GHI</small></button><button type="button" data-digit="5">5<small>JKL</small></button><button type="button" data-digit="6">6<small>MNO</small></button><button type="button" data-digit="7">7<small>PQRS</small></button><button type="button" data-digit="8">8<small>TUV</small></button><button type="button" data-digit="9">9<small>WXYZ</small></button><button type="button" data-digit="*">*</button><button type="button" data-digit="0">0<small>+</small></button><button type="button" data-digit="#">#</button></div><div class="gts-ios-dialer-actions"><button type="button" data-dial aria-label="Позвонить">☎</button><button type="button" data-phone-delete aria-label="Удалить последнюю цифру">⌫</button></div></div></section><section class="gts-ios-app-view" data-phone-app="contacts"><header class="gts-ios-app-header"><button type="button" data-phone-home aria-label="Домой">‹</button><b>Контакты</b><span>ГОРОДСКИЕ СЛУЖБЫ</span></header><div class="gts-ios-service-list"><button type="button" data-service="police"><span class="gts-ios-contact-avatar police">✦</span><span class="gts-ios-contact-copy"><b>Полиция</b><small>Экстренная служба</small></span><strong>102</strong><i>›</i></button><button type="button" data-service="ambulance"><span class="gts-ios-contact-avatar medical">+</span><span class="gts-ios-contact-copy"><b>Скорая помощь</b><small>Экстренная служба</small></span><strong>103</strong><i>›</i></button><button type="button" data-service="fire"><span class="gts-ios-contact-avatar fire">✹</span><span class="gts-ios-contact-copy"><b>Пожарная служба</b><small>Экстренная служба</small></span><strong>101</strong><i>›</i></button><button type="button" data-service="taxi"><span class="gts-ios-contact-avatar taxi">↗</span><span class="gts-ios-contact-copy"><b>Такси</b><small>Городской перевозчик</small></span><strong>555-0101</strong><i>›</i></button></div></section><section class="gts-ios-app-view" data-phone-app="info"><header class="gts-ios-app-header"><button type="button" data-phone-home aria-label="Домой">‹</button><b>Настройки</b><span>GTS MOBILE</span></header><div class="gts-ios-settings-card"><div class="gts-ios-settings-row"><span class="gts-ios-settings-symbol">◉</span><span><b>Сеть Сочи Mobile</b><small>Подключено · LTE</small></span><strong>●</strong></div><div class="gts-ios-settings-row"><span class="gts-ios-settings-symbol">⌖</span><span><b>Геолокация</b><small>Городская карта доступна</small></span><strong>●</strong></div><p>Телефон персонажа · GTS 01<br>Нажми P, чтобы убрать устройство.</p></div></section><p class="gts-ios-call-result" data-call-result role="status"></p><button type="button" class="gts-ios-home-indicator" data-phone-home aria-label="На главный экран"></button></div></div></div></div><button type="button" class="gts-phone-close" data-close aria-label="Закрыть телефон">×</button></div>';
    root.append(this.phone);
    this.phoneClock = this.phone.querySelector("[data-phone-clock]")!;
    this.phoneDate = this.phone.querySelector("[data-phone-date]")!;
    this.numberInput = this.phone.querySelector("input")!;
    this.callResult = this.phone.querySelector("[data-call-result]")!;
    this.phone.querySelector("[data-close]")!.addEventListener("click",()=>this.togglePhone(false));
    this.phone.querySelectorAll<HTMLButtonElement>("[data-phone-home]").forEach(button=>button.addEventListener("click",()=>this.showPhoneApp(null)));
    this.phone.querySelectorAll<HTMLButtonElement>("[data-app]").forEach(button=>button.addEventListener("click",()=>{
      const app = button.dataset.app;
      if(app==="map"){this.togglePhone(false);this.mapPanel.classList.add("open");return;}
      this.showPhoneApp(app as "dialer"|"contacts"|"info");
    }));
    this.phone.querySelectorAll<HTMLButtonElement>("[data-service]").forEach(button=>button.addEventListener("click",()=>this.call(button.dataset.service as "police"|"ambulance"|"fire"|"taxi")));
    this.phone.querySelectorAll<HTMLButtonElement>("[data-digit]").forEach(button=>button.addEventListener("click",()=>{
      if(this.numberInput.value.length<12)this.numberInput.value+=button.dataset.digit??"";
    }));
    this.phone.querySelector("[data-phone-delete]")!.addEventListener("click",()=>{this.numberInput.value=this.numberInput.value.slice(0,-1);});
    this.phone.querySelector("[data-dial]")!.addEventListener("click",()=>this.dial());
    this.numberInput.addEventListener("keydown",event=>{if(event.key==="Enter")this.dial();});
    this.phone.addEventListener("click",event=>{if(event.target===this.phone||((event.target as HTMLElement).classList.contains("gts-phone-stage")))this.togglePhone(false);});
    addEventListener("keydown",this.onKey);
  }

  private showTutorial(mode: "vehicle" | "foot") {
    let dismissed = false;
    try { dismissed = localStorage.getItem("gts-tutorial-seen-v1") === "1"; } catch { dismissed = false; }
    if (dismissed) return;
    const text = this.tutorial.querySelector<HTMLElement>("[data-tutorial-text]")!;
    if (mode === "vehicle") {
      text.textContent = `${getActionKeyLabel("forward")} / ${getActionKeyLabel("backward")} — газ и тормоз · ${getActionKeyLabel("left")} / ${getActionKeyLabel("right")} — руль · ${getActionKeyLabel("handbrake")} — ручник · ${getActionKeyLabel("enterExit")} — выйти из транспорта.`;
    } else {
      text.textContent = `${getActionKeyLabel("forward")} / ${getActionKeyLabel("backward")} — движение · ${getActionKeyLabel("left")} / ${getActionKeyLabel("right")} — поворот · ${getActionKeyLabel("sprint")} — бег · 4–8 — оружие · ЛКМ — огонь · ПКМ — прицел · T — перезарядка · зажми ЛКМ и двигай мышь, чтобы вращать камеру. Подойди к машине, велосипеду или скутеру и нажми ${getActionKeyLabel("enterExit")}, чтобы сесть.`;
    }
    this.tutorial.classList.add("visible");
  }

  private onPlayerMode = (event: CustomEvent<{ mode: "vehicle" | "foot" }>) => {
    this.showTutorial(event.detail.mode);
  };

  private onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.code === "KeyM") {
      this.togglePhone(false);
      this.mapPanel.classList.toggle("open");
    }
    if (event.code === "KeyP") {
      this.mapPanel.classList.remove("open");
      this.togglePhone();
    }
    if (event.code === "Escape") { this.mapPanel.classList.remove("open"); this.togglePhone(false); }
  };

  setWorld(edges: MapEdge[]) {
    this.edges = edges;
    this.localCells.clear();
    for(const edge of edges)for(let i=1;i<edge.pts.length;i++){
      const a=edge.pts[i-1],b=edge.pts[i],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/128));
      for(let j=0;j<=steps;j++){const key=`${Math.floor((a[0]+(b[0]-a[0])*j/steps)/256)}:${Math.floor((a[1]+(b[1]-a[1])*j/steps)/256)}`;if(!this.localCells.has(key))this.localCells.set(key,new Set());this.localCells.get(key)!.add(edge);}
    }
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
    const open = force ?? !this.phone.classList.contains("open");
    this.phone.classList.toggle("open",open);
    this.onPhoneVisibility(open);
    if(open){this.updatePhoneClock();this.showPhoneApp(null);}
    else this.numberInput.blur();
  }

  private setPhoneMessage(message:string,error=false) {
    this.callResult.textContent=message;
    this.callResult.classList.toggle("visible",!!message);
    this.callResult.classList.toggle("error",error);
  }

  private updatePhoneClock() {
    const now = new Date();
    this.phoneClock.textContent = new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",hour:"2-digit",minute:"2-digit"}).format(now);
    this.phoneDate.textContent = new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",weekday:"long",day:"numeric",month:"long"}).format(now).toUpperCase();
  }

  private showPhoneApp(app:"dialer"|"contacts"|"info"|null) {
    this.phone.querySelector(".gts-ios-home-view")?.classList.toggle("active",app===null);
    this.phone.querySelectorAll<HTMLElement>("[data-phone-app]").forEach(view=>view.classList.toggle("active",view.dataset.phoneApp===app));
    if(app==="dialer")this.numberInput.focus();
  }

  private call(type:"police"|"ambulance"|"fire"|"taxi") {
    const result=this.onCall(type);
    this.setPhoneMessage(result.message,!result.ok);
  }

  private dial() {
    const number=this.numberInput.value.replace(/[^0-9]/g,"");
    const type=number==="102"?"police":number==="103"?"ambulance":number==="101"?"fire":number==="5550101"?"taxi":null;
    if(!type){this.setPhoneMessage("Номер не найден в контактах",true);return;}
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
    if(full){const filter=this.mapPanel.querySelector<HTMLSelectElement>('[data-poi-filter]')?.value??'all';
      for(const poi of this.mapProvider().pois){if(filter!=='all'&&poi.kind!==filter)continue;const style=POI_STYLES[poi.kind as keyof typeof POI_STYLES];if(!style)continue;const px=ox+poi.x*scale,py=oy-poi.y*scale;ctx.fillStyle=style.color;ctx.beginPath();ctx.arc(px,py,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#142027';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText(style.symbol,px,py+3);}
    }
    ctx.fillStyle="#f5d16e";ctx.beginPath();ctx.arc(x,y,full?8:5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#fff";ctx.lineWidth=full?3:2;ctx.stroke();
  }

  private drawLocal(position:GameHudState){
    const ctx=this.mini.getContext('2d');if(!ctx)return;
    const w=this.mini.width,h=this.mini.height,radius=210,scale=w/(radius*2),x=position.x,y=-position.z;
    const px=(a:number)=>w/2+(a-x)*scale,py=(b:number)=>h/2-(b-y)*scale;
    ctx.fillStyle='#182324';ctx.fillRect(0,0,w,h);
    const features=this.mapProvider(),colors:Record<string,string>={nightclub:'#675080',clothes:'#80586b',supermarket:'#426d4c',mall:'#7b6945',cars:'#3d667c'};
    for(const building of features.buildings){const p=building.pts;if(!p.length||Math.abs(p[0].x-x)>radius+100||Math.abs(-p[0].z-y)>radius+100)continue;ctx.beginPath();p.forEach((a:any,i:number)=>i?ctx.lineTo(px(a.x),py(-a.z)):ctx.moveTo(px(a.x),py(-a.z)));ctx.closePath();ctx.fillStyle=colors[building.kind]??'#3d4646';ctx.fill();}
    const nearby=new Set<MapEdge>();for(let cx=Math.floor((x-radius)/256);cx<=Math.floor((x+radius)/256);cx++)for(let cy=Math.floor((y-radius)/256);cy<=Math.floor((y+radius)/256);cy++)for(const edge of this.localCells.get(`${cx}:${cy}`)??[])nearby.add(edge);
    ctx.lineWidth=2;ctx.strokeStyle='#a0aba5';for(const edge of nearby){ctx.beginPath();edge.pts.forEach(([a,b],i)=>i?ctx.lineTo(px(a),py(b)):ctx.moveTo(px(a),py(b)));ctx.stroke();}
    const route=features.route??[];ctx.strokeStyle='#6ee7f7';ctx.lineWidth=4;ctx.lineJoin='round';ctx.beginPath();route.forEach(([a,b],i)=>i?ctx.lineTo(px(a),py(b)):ctx.moveTo(px(a),py(b)));ctx.stroke();
    const occupied=new Set<string>();
    for(const poi of features.pois){if(Math.abs(poi.x-x)>radius-15||Math.abs(poi.y-y)>radius-15)continue;const cell=`${Math.floor(px(poi.x)/17)}:${Math.floor(py(poi.y)/17)}`;if(occupied.has(cell))continue;occupied.add(cell);const style=POI_STYLES[poi.kind as keyof typeof POI_STYLES];if(!style)continue;ctx.fillStyle=style.color;ctx.beginPath();ctx.arc(px(poi.x),py(poi.y),7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#142027';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText(style.symbol,px(poi.x),py(poi.y)+3);}
    ctx.fillStyle='#f5d16e';ctx.beginPath();ctx.moveTo(w/2,h/2-6);ctx.lineTo(w/2-4,h/2+5);ctx.lineTo(w/2+4,h/2+5);ctx.closePath();ctx.fill();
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
    const cash=Math.max(0,position.cash??0);this.money.textContent=`${cash.toLocaleString("ru-RU")} РУБ.`;
    this.money.classList.toggle('changed',this.lastCash!==null&&cash!==this.lastCash);this.lastCash=cash;
    for(const [name,value]of [['health',position.health??100],['armor',position.armor??0],['stamina',position.stamina??100]] as [string,number][]){const meter=this.vitals.querySelector<HTMLMeterElement>(`[data-${name}-meter]`);if(meter)meter.value=value;const label=this.vitals.querySelector(`[data-${name}]`);if(label)label.textContent=String(Math.ceil(value));}
    this.vitals.classList.toggle('critical',(position.health??100)<30);this.death.classList.toggle('visible',!!position.dead);
    this.vitals.style.boxShadow=`0 0 ${20*(position.hurt??0)}px #ff3434`;

    this.walletHint.textContent = position.nearbyWallet ? "F · PICK UP WALLET" : position.isOnFoot && position.nearVehicle ? "E · ENTER VEHICLE · DRAG MOUSE TO LOOK" : position.isOnFoot ? "WASD · WALK  /  SHIFT · RUN  /  DRAG MOUSE TO LOOK" : "E · EXIT VEHICLE";
    this.walletHint.classList.toggle("visible", !!position.nearbyWallet || !!position.isOnFoot);
    this.wanted.textContent = "★".repeat(position.stars) + "☆".repeat(5 - position.stars);
    this.wantedMessage.textContent = position.message;
    const minutes=Math.floor(position.gameHours*60);this.clock.textContent=`${String(Math.floor(minutes/60)%24).padStart(2,"0")}:${String(minutes%60).padStart(2,"0")}`;
    this.street.textContent = position.roadName || (position.drifting ? "DRIFTING" : "СОЧИ");
    if (position.serviceStatus && position.serviceStatus !== this.lastServiceStatus) {
      this.lastServiceStatus = position.serviceStatus;
      this.setPhoneMessage(position.serviceStatus);
    }
    if (position.drifting && position.roadName) this.street.textContent += " · DRIFT";
    if(performance.now()-this.lastMini>150){this.drawLocal(position);this.lastMini=performance.now();}
    if(this.mapPanel.classList.contains("open"))this.drawPlayer(this.full,this.fullBase,position,true);
  }

  destroy(){removeEventListener("keydown",this.onKey);}
}
