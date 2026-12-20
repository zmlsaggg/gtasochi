export const GOODS=Object.freeze({
 water:{name:'Вода',price:45,stock:12,kind:'food',effect:'stamina',amount:20},
 sandwich:{name:'Сэндвич',price:110,stock:8,kind:'food',effect:'health',amount:15},
 medkit:{name:'Аптечка',price:350,stock:4,kind:'pharmacy',effect:'health',amount:45},
 fuse:{name:'Плавкий предохранитель',price:90,stock:6,kind:'hardware'},
 outfit:{name:'Красная рубашка',price:650,stock:1,kind:'clothes',effect:'outfit',amount:2}
});
export function shopCategory(b){const tag=b.tags?.shop;return tag==='clothes'||b.kind==='clothes'?'clothes':tag==='chemist'||b.kind==='pharmacy'||b.tags?.amenity==='pharmacy'?'pharmacy':tag==='hardware'||tag==='electronics'?'hardware':['supermarket','convenience','grocery'].includes(tag)||['supermarket','mall'].includes(b.kind)?'food':null;}
export function shopGoods(category){return Object.entries(GOODS).filter(([,item])=>item.kind===category||category==='food'&&item.kind==='hardware').map(([id])=>id);}
export function cleanInventory(raw){const items=Object.create(null),stocks=Object.create(null);for(const id of Object.keys(GOODS)){const n=raw?.items?.[id];if(Number.isInteger(n)&&n>0)items[id]=Math.min(n,99);}for(const [key,stock]of Object.entries(raw?.stocks??{}).slice(0,128)){if(!stock||typeof stock!=='object')continue;stocks[key]={};for(const [id,item]of Object.entries(GOODS)){const n=stock[id];if(Number.isInteger(n))stocks[key][id]=Math.max(0,Math.min(item.stock,n));}}return {items,stocks};}
export function purchase(cash,inventory,shop,category,id){
 const item=GOODS[id];if(!item||!shopGoods(category).includes(id))return {ok:false,message:'Нет в ассортименте'};
 const stock=inventory.stocks[shop]?.[id]??item.stock;
 if(stock<=0)return {ok:false,message:'Товар закончился'};
 if(!Number.isFinite(cash)||cash<item.price)return {ok:false,message:'Недостаточно денег'};
 if((inventory.items[id]??0)>=99||id==='outfit'&&inventory.items.outfit)return {ok:false,message:'Уже в инвентаре'};
 if(!inventory.stocks[shop]&&Object.keys(inventory.stocks).length>=128)return {ok:false,message:'Лимит сохранённых магазинов'};
 inventory.stocks[shop]={...inventory.stocks[shop],[id]:stock-1};inventory.items[id]=(inventory.items[id]??0)+1;
 return {ok:true,cash:cash-item.price,message:`Куплено: ${item.name}`};
}
export function takeItem(inventory,id){if(!(inventory.items[id]>0))return false;inventory.items[id]--;if(!inventory.items[id])delete inventory.items[id];return true;}
/** Explicit mapped node POIs inside a footprint can identify that building's shop. */
export function shoppingBuildings(buildings,pois){return buildings.map(b=>{if(shopCategory(b))return b;const p=b.pts;if(!p?.length)return b;const minX=Math.min(...p.map(v=>v.x)),maxX=Math.max(...p.map(v=>v.x)),minZ=Math.min(...p.map(v=>v.z)),maxZ=Math.max(...p.map(v=>v.z));for(const poi of pois){if(!['clothes','supermarket','mall'].includes(poi.kind)||poi.x<minX||poi.x>maxX||-poi.y<minZ||-poi.y>maxZ)continue;let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],c=p[j];if((a.z>-poi.y)!==(c.z>-poi.y)&&poi.x<(c.x-a.x)*(-poi.y-a.z)/(c.z-a.z)+a.x)inside=!inside;}if(inside)return {...b,kind:poi.kind,name:poi.name||b.name};}return b;});}
