import {getActionKeyLabel} from './KeyboardBindings';
import {GOODS} from '../game/shop-inventory.js';
import './inventory.css';
export class InventoryPanel{
 private root=document.createElement('section');private open=false;
 constructor(private read:()=>{items:Record<string,number>;cash:number},private use:(id:string)=>string){
 this.root.className='gts-inventory';this.root.hidden=true;this.root.innerHTML='<h2>РЮКЗАК</h2><p data-money></p><div data-items></div><p data-result role="status"></p><button data-close>ЗАКРЫТЬ · I / ESC</button>';
 (document.querySelector('#hud')??document.body).append(this.root);this.root.querySelector('[data-close]')!.addEventListener('click',()=>this.toggle(false));addEventListener('keydown',this.key,true);
 const button=document.createElement('button');button.className='gts-inventory-button';button.textContent=`РЮКЗАК · ${getActionKeyLabel('inventory')}`;button.onclick=()=>this.toggle(!this.open);this.root.after(button);this.button=button;
 }
 private button:HTMLButtonElement;
 private key=(e:KeyboardEvent)=>{if(e.repeat||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;if(e.code==='KeyI'||e.code==='Escape'&&this.open){e.preventDefault();e.stopImmediatePropagation();this.toggle(!this.open);}};
 toggle(open:boolean){if(open&&document.querySelector('.gts-menu.open,.gts-pause:not(.hidden),.gts-dialogue.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open'))return;this.open=open;this.root.hidden=!open;this.root.classList.toggle('open',open);if(open)this.render();}
 private render(){const state=this.read();this.root.querySelector('[data-money]')!.textContent=`${state.cash} ₽ · предметы сохраняются вместе с игрой`;const list=this.root.querySelector('[data-items]')!;list.replaceChildren();for(const [id,n]of Object.entries(state.items)){const item=(GOODS as any)[id];if(!item||!n)continue;const row=document.createElement('button');row.textContent=`${item.name} ×${n} · ${item.effect?'Использовать':'Материал для заданий'}`;row.disabled=!item.effect;row.onclick=()=>{const message=this.use(id);this.render();this.root.querySelector('[data-result]')!.textContent=message;};list.append(row);}if(!list.children.length)list.textContent='Пока пусто. Загляните в магазин.';}
 dispose(){removeEventListener('keydown',this.key,true);this.root.remove();this.button.remove();}
}
