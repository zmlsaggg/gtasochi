export const touchInput = { x: 0, y: 0, throttle: 0, brake: 0, handbrake: false, fire: false, aim:false, weaponDelta: 0 };
export function resetTouchInput() { Object.assign(touchInput,{x:0,y:0,throttle:0,brake:0,handbrake:false,fire:false,aim:false,weaponDelta:0}); }

export class TouchControls {
  private root = document.createElement('div');
  private query = matchMedia('(any-pointer: coarse)');
  private enabled = false;
  private onPlayerMode = (event: Event) => {
    const mode = (event as CustomEvent<{mode?:string}>).detail?.mode;
    const foot = mode === "foot";
    this.root.classList.toggle("mode-foot",foot);
    if(!foot){touchInput.fire=false;touchInput.weaponDelta=0;}
  };
  constructor() {
    this.root.className='gts-touch hidden';
    this.root.innerHTML='<div class="touch-stick" aria-label="Джойстик движения"><span></span></div><div class="touch-actions"><button data-key="KeyE">Войти / выйти</button><button data-key="KeyF">Подобрать</button><button data-key="KeyJ">Поговорить</button><button data-key="KeyH">Двери авто</button><button data-key="KeyC">Камера</button><button data-key="Escape">Пауза</button><button data-hold="handbrake">Ручник / бег</button><button data-hold="brake">Тормоз / назад</button><button data-hold="throttle">Газ</button><button data-hold="fire">Огонь</button><button data-hold="aim">Прицел</button><button data-key="KeyT">Перезарядить</button><button data-weapon="-1">Оружие −</button><button data-weapon="1">Оружие +</button></div>';
    document.body.append(this.root);
    this.query.addEventListener('change',this.refresh);
    window.addEventListener("gts-player-mode",this.onPlayerMode);
    window.addEventListener('blur',this.reset);
    document.addEventListener('visibilitychange',this.reset);
    const stick=this.root.querySelector<HTMLElement>('.touch-stick')!, knob=stick.firstElementChild as HTMLElement;
    let pointer: number|null=null;
    const move=(event:PointerEvent)=>{
      if(event.pointerId!==pointer)return;
      const r=stick.getBoundingClientRect(),radius=r.width*.34;
      let x=(event.clientX-r.left-r.width/2)/radius,y=(event.clientY-r.top-r.height/2)/radius;
      const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}
      touchInput.x=x;touchInput.y=-y;knob.style.transform=`translate(${x*radius}px,${y*radius}px)`;
    };
    stick.onpointerdown=event=>{if(pointer!==null)return;event.preventDefault();pointer=event.pointerId;stick.setPointerCapture(pointer);move(event);};
    stick.onpointermove=move;
    const release=(event:PointerEvent)=>{if(event.pointerId!==pointer)return;pointer=null;touchInput.x=touchInput.y=0;knob.style.transform='';};
    stick.onpointerup=release;stick.onpointercancel=release;stick.onlostpointercapture=release;
    this.root.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach(button=>{
      const key=button.dataset.hold as 'throttle'|'brake'|'handbrake'|'fire'|'aim';
      let id:number|null=null;
      const set=(down:boolean)=>{
        if(key==='handbrake')touchInput.handbrake=down;
        else if(key==='fire')touchInput.fire=down;
        else if(key==='aim')touchInput.aim=down;
        else touchInput[key]=down?1:0;
        button.classList.toggle('pressed',down);
      };
      button.onpointerdown=e=>{if(id!==null)return;e.preventDefault();id=e.pointerId;button.setPointerCapture(id);set(true);};
      const up=(e:PointerEvent)=>{if(e.pointerId!==id)return;id=null;set(false);};
      button.onpointerup=up;button.onpointercancel=up;button.onlostpointercapture=up;
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(button=>button.onclick=()=>{
      const code=button.dataset.key!;
      window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-weapon]').forEach(button=>button.onclick=()=>{
      touchInput.weaponDelta+=Number(button.dataset.weapon)||0;
    });
  }
  private reset=()=>{resetTouchInput();this.root.querySelector<HTMLElement>('.touch-stick span')!.style.transform='';this.root.querySelectorAll('.pressed').forEach(e=>e.classList.remove('pressed'));};
  private refresh=()=>{this.root.classList.toggle('hidden',!this.enabled||!(this.query.matches||navigator.maxTouchPoints>0));};
  show(value:boolean){this.enabled=value;this.reset();this.refresh();}
}
