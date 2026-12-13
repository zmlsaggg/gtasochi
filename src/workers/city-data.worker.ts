type CityData={roads:unknown[];buildings:unknown[];trees?:[number,number][];lamps?:[number,number][];signals?:[number,number][]};
type WorkerMessage={url:string};
const workerScope=self as unknown as {onmessage:((event:MessageEvent<WorkerMessage>)=>void)|null;postMessage:(value:unknown)=>void};
workerScope.onmessage=async(event)=>{
 const {url}=event.data;
 try{
  workerScope.postMessage({type:"progress",message:"Скачиваем базу дорог, зданий и районов…"});
  const response=await fetch(url,{cache:"force-cache"});
  if(!response.ok)throw new Error("HTTP "+response.status+" while loading city snapshot");
  const total=Number(response.headers.get("content-length")||0);
  const reader=response.body?.getReader();
  let source="";
  if(reader){
   const decoder=new TextDecoder();
   let received=0,lastReport=0;
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    received+=value.byteLength;
    source+=decoder.decode(value,{stream:true});
    if(received-lastReport>=2*1024*1024){
     const loaded=(received/1024/1024).toFixed(1);
     const size=total?"/ "+(total/1024/1024).toFixed(1)+" MB":"MB";
     workerScope.postMessage({type:"progress",message:`Скачиваем городские данные · ${loaded} ${size}`});
     lastReport=received;
    }
   }
   source+=decoder.decode();
  }else source=await response.text();
  workerScope.postMessage({type:"progress",message:"Данные получены. Разбираем карту в фоновом потоке…"});
  const city=JSON.parse(source) as CityData;
  if(!Array.isArray(city.roads)||!Array.isArray(city.buildings))throw new Error("City snapshot has an invalid schema");
  workerScope.postMessage({type:"progress",message:`Карта разобрана · ${city.roads.length.toLocaleString("ru-RU")} дорог · ${city.buildings.length.toLocaleString("ru-RU")} зданий`});
  workerScope.postMessage({ok:true,city});
 }catch(error){workerScope.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};