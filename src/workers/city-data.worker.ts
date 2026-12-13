type CityData={roads:unknown[];buildings:unknown[];trees?:[number,number][];lamps?:[number,number][];signals?:[number,number][]};
self.onmessage=async(event:MessageEvent<{url:string}>)=>{
 const {url}=event.data;
 try{
  const response=await fetch(url,{cache:"force-cache"});
  if(!response.ok)throw new Error("HTTP "+response.status+" while loading city snapshot");
  const text=await response.text();
  const city=JSON.parse(text) as CityData;
  if(!Array.isArray(city.roads)||!Array.isArray(city.buildings))throw new Error("City snapshot has an invalid schema");
  (self as DedicatedWorkerGlobalScope).postMessage({ok:true,city});
 }catch(error){(self as DedicatedWorkerGlobalScope).postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
