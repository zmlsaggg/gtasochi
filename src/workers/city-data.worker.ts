type CityData={roads:unknown[];buildings:unknown[];trees?:[number,number][];lamps?:[number,number][];signals?:[number,number][];crossings?:[number,number][];water: [number,number][][];coastline: [number,number][][]};
type WorkerMessage={url:string};
const workerScope=self as unknown as {onmessage:((event:MessageEvent<WorkerMessage>)=>void)|null;postMessage:(value:unknown)=>void};

workerScope.onmessage=async(event)=>{
 const {url}=event.data;
 try{
  workerScope.postMessage({type:"progress",message:"Скачиваем сжатую карту Сочи…"});
  const response=await fetch(url,{cache:"no-cache",signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw new Error("HTTP "+response.status+" while loading compressed city snapshot");
  if(!response.body)throw new Error("The city archive response has no readable body");
  if(typeof DecompressionStream==="undefined")throw new Error("Ваш браузер не поддерживает распаковку gzip. Обновите Firefox или Chrome.");

  const total=Number(response.headers.get("content-length")||0);
  const [archiveForInflate,archiveForCount]=response.body.tee();
  let received=0,lastReport=0;
  const countTask=(async()=>{
   const reader=archiveForCount.getReader();
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    received+=value.byteLength;
    if(received-lastReport>=256*1024){
     const loaded=(received/1024/1024).toFixed(2);
     const size=total?"/ "+(total/1024/1024).toFixed(2)+" MB":" MB";
     workerScope.postMessage({type:"progress",fraction:total>0?Math.min(.85,received/total*.85):undefined,message:"Скачиваем архив города · "+loaded+size});
     lastReport=received;
    }
   }
  })();

  workerScope.postMessage({type:"progress",message:"Карта скачивается и распаковывается в фоновом потоке…"});
  const reader=archiveForInflate.pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder=new TextDecoder();
  let source="";
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   source+=decoder.decode(value,{stream:true});
  }
  source+=decoder.decode();
  await countTask;

  workerScope.postMessage({type:"progress",fraction:.9,message:"Архив распакован · "+(received/1048576).toFixed(2)+" MB передано · разбираем данные…"});
  const city=JSON.parse(source) as CityData;
  if(!Array.isArray(city.roads)||!Array.isArray(city.buildings)||!Array.isArray(city.water)||!Array.isArray(city.coastline))throw new Error("City physics snapshot has an invalid schema");
  workerScope.postMessage({type:"progress",fraction:1,message:"Карта готова · "+city.roads.length.toLocaleString("ru-RU")+" дорог · "+city.buildings.length.toLocaleString("ru-RU")+" зданий"});
  workerScope.postMessage({ok:true,city});
 }catch(error){
  workerScope.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});
 }
};
