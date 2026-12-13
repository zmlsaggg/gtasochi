type CityData={roads:unknown[];buildings:unknown[];trees?:[number,number][];lamps?:[number,number][];signals?:[number,number][]};
const workerScope=self as unknown as {onmessage:((event:MessageEvent<{url:string}>)=>void)|null;postMessage:(value:unknown)=>void};
workerScope.onmessage=async(event)=>{
 const {url}=event.data;
 try{
  const response=await fetch(url,{cache:"force-cache"});
  if(!response.ok)throw new Error("HTTP "+response.status+" while loading city snapshot");
  const source=await response.text();
  const city=JSON.parse(source) as CityData;
  if(!Array.isArray(city.roads)||!Array.isArray(city.buildings))throw new Error("City snapshot has an invalid schema");
  workerScope.postMessage({ok:true,city});
 }catch(error){workerScope.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});}
};
