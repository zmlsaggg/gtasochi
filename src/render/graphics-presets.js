/** Conservative hints, not a hardware inventory: browsers may hide RAM/GPU information. */
export const QUALITY_NAMES=['minimum','low','medium','high','maximum'];
export const PRESETS={
 minimum:{base:'low',resolution:.62,distance:650,texture:256,shadows:false,details:false},
 low:{base:'low',resolution:.85,distance:1100,texture:512,shadows:false,details:true},
 medium:{base:'medium',resolution:1,distance:2200,texture:1024,shadows:true,details:true},
 high:{base:'high',resolution:1,distance:3600,texture:2048,shadows:true,details:true},
 maximum:{base:'high',resolution:1,distance:4200,texture:4096,shadows:true,details:true}
};
export function chooseAutoQuality({mobile=false,memory=0,cores=0,gpu=''}={}){
 if(mobile)return 'low';
 if((memory>0&&memory<=4)||(cores>0&&cores<=4)||/swiftshader|llvmpipe|software/i.test(gpu))return 'low';
 if(memory>=8&&cores>=8&&/nvidia|radeon|apple m[2-9]|rtx|geforce/i.test(gpu))return 'high';
 return 'medium';
}
export function detectAutoQuality(){
 if(typeof navigator==='undefined')return 'medium';
 const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/i.test(navigator.userAgent));
 // Do not allocate a WebGL context before Start just to fingerprint the GPU.
 return chooseAutoQuality({mobile,memory:navigator.deviceMemory??0,cores:navigator.hardwareConcurrency??0});
}
