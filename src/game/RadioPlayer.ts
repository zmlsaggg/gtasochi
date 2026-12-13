export class RadioPlayer {
  private audio=new Audio();
  private panel:HTMLElement;
  private select:HTMLSelectElement;
  private status:HTMLElement;
  private stations:{name:string;url_resolved:string;codec?:string;bitrate?:number}[]=[];
  private loaded=false;
  private openState=false;
  private musicMaster=.55;

  constructor(root:HTMLElement){
    this.audio.preload="none";try{this.musicMaster=Number(JSON.parse(localStorage.getItem("gts-audio-v1")||"{}").musicVolume??.55);}catch{this.musicMaster=.55;}this.audio.volume=.55*this.musicMaster;
    this.panel=document.createElement("section");this.panel.className="gts-radio";
    this.panel.innerHTML='<header>SOCHI FM <button data-close>×</button></header><p class="gts-radio-sub">ИНТЕРНЕТ-РАДИО · РОССИЯ</p><select aria-label="Радиостанция"><option>Загружаем эфиры…</option></select><div class="gts-radio-controls"><button data-play>▶ СЛУШАТЬ</button><button data-stop>■ СТОП</button></div><label>ГРОМКОСТЬ <input data-volume type="range" min="0" max="1" step=".05" value=".55"></label><p class="gts-radio-status">Нажми R, чтобы открыть радио</p><small>Потоки принадлежат радиостанциям; каталог — Radio Browser.</small>';
    root.append(this.panel);this.select=this.panel.querySelector("select")!;this.status=this.panel.querySelector(".gts-radio-status")!;
    this.panel.querySelector("[data-close]")!.addEventListener("click",()=>this.toggle(false));
    this.panel.querySelector("[data-play]")!.addEventListener("click",()=>this.play());
    this.panel.querySelector("[data-stop]")!.addEventListener("click",()=>this.stop());
    this.panel.querySelector<HTMLInputElement>("[data-volume]")!.addEventListener("input",event=>this.audio.volume=Number((event.target as HTMLInputElement).value)*this.musicMaster);
    this.audio.addEventListener("playing",()=>this.status.textContent="ЭФИР ВОСПРОИЗВОДИТСЯ");
    this.audio.addEventListener("error",()=>this.status.textContent="Поток недоступен. Выбери другую станцию.");
    addEventListener("keydown",this.onKey);
    addEventListener("gts-audio-levels",this.onAudioLevels as EventListener);
  }

  private onAudioLevels=(event:CustomEvent<{musicVolume:number}>)=>{this.musicMaster=event.detail.musicVolume;const slider=this.panel.querySelector<HTMLInputElement>("[data-volume]");this.audio.volume=Number(slider?.value??.55)*this.musicMaster;};

  private onKey=(event:KeyboardEvent)=>{
    if(event.code==="KeyR"&&!event.repeat&&!document.querySelector(".gts-menu.open")&&!(event.target instanceof HTMLInputElement)&&!(event.target instanceof HTMLSelectElement))this.toggle();
  };

  private toggle(force?:boolean){
    this.openState=force??!this.openState;this.panel.classList.toggle("open",this.openState);
    if(this.openState&&!this.loaded)void this.loadStations();
  }

  private async loadStations(){
    this.status.textContent="Ищем работающие российские эфиры…";
    try{
      const response=await fetch("https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/RU?limit=60&order=votes&reverse=true&hidebroken=true");
      if(!response.ok)throw new Error("Radio directory returned "+response.status);
      const data=await response.json();
      this.stations=data.filter((item:any)=>item.url_resolved&&/^https:/.test(item.url_resolved)&&item.name).map((item:any)=>({name:String(item.name).slice(0,90),url_resolved:item.url_resolved,codec:item.codec,bitrate:item.bitrate}));
      this.select.innerHTML="";
      for(const station of this.stations){const option=document.createElement("option");option.value=station.url_resolved;option.textContent=station.name+(station.codec?" · "+station.codec:"");this.select.append(option);}
      this.loaded=true;this.status.textContent=this.stations.length?"Выбери станцию и нажми «Слушать»":"Каталог пока не вернул станции.";
    }catch(error){this.status.textContent="Не удалось загрузить каталог. Проверь интернет или попробуй позже.";console.warn("Radio Browser unavailable",error);}
  }

  private async play(){
    const url=this.select.value;if(!url){this.status.textContent="Сначала выбери станцию";return;}
    if(this.audio.src!==url)this.audio.src=url;
    try{await this.audio.play();this.status.textContent="Подключаемся к эфиру…";}catch{this.status.textContent="Браузер не смог открыть поток. Попробуй другую станцию.";}
  }

  private stop(){this.audio.pause();this.audio.removeAttribute("src");this.audio.load();this.status.textContent="Радио выключено";}
  destroy(){removeEventListener("keydown",this.onKey);removeEventListener("gts-audio-levels",this.onAudioLevels as EventListener);this.stop();this.panel.remove();}
}
