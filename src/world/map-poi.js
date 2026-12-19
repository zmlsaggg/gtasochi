export const POI_STYLES={nightclub:{symbol:'♫',label:'Клуб',color:'#c28bff'},clothes:{symbol:'♧',label:'Одежда',color:'#f49cc3'},supermarket:{symbol:'S',label:'Супермаркет',color:'#82ce91'},mall:{symbol:'M',label:'Торговый центр',color:'#eac36c'},cars:{symbol:'A',label:'Автосалон',color:'#80c5ef'},food:{symbol:'●',label:'Кафе / ресторан',color:'#e89966'}};
export function poiKind(tags={}){
 if(tags.amenity==='nightclub')return 'nightclub';
 if(['clothes','shoes','fashion'].includes(tags.shop))return 'clothes';
 if(['supermarket','convenience'].includes(tags.shop))return 'supermarket';
 if(tags.shop==='mall'||tags.building==='mall')return 'mall';
 if(tags.shop==='car'||tags.amenity==='car_rental')return 'cars';
 if(['cafe','restaurant','bar','fast_food'].includes(tags.amenity))return 'food';
 return null;
}
export function featurePOI(feature){
 const kind=poiKind(feature.tags);if(!kind||!feature.geometry?.length)return null;
 const points=feature.geometry,closed=points.length>2&&points[0].x===points.at(-1).x&&points[0].z===points.at(-1).z?points.slice(0,-1):points;
 const x=closed.reduce((s,p)=>s+p.x,0)/closed.length,z=closed.reduce((s,p)=>s+p.z,0)/closed.length;
 return {id:String(feature.id),x,y:-z,kind,name:feature.name??feature.tags?.name??POI_STYLES[kind].label};
}
