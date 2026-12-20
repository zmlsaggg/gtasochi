// Optional asset-generation tool only. No speech engine is shipped in the client.
// ESPEAK_MODULE must point to espeak-ng@1.0.2/dist/espeak-ng.js (GPL-3.0-or-later).
// Text and synthesized output are original project assets, not recordings of real people.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {citizenProfile,citizenReply} from '../src/game/citizen-profile.js';
if(!process.env.ESPEAK_MODULE)throw new Error('Set ESPEAK_MODULE to the optional espeak-ng module; do not add it to browser dependencies.');
const {default:engine}=await import(pathToFileURL(path.resolve(process.env.ESPEAK_MODULE)).href);
const texts=[...new Set(['hello','city','day','bye'].flatMap(topic=>Array.from({length:3},(_,id)=>citizenReply(citizenProfile(id),topic))).concat(citizenReply(citizenProfile(0),'hello',true)))];
const directory='public/audio/citizens';await fs.mkdir(directory,{recursive:true});const bank={};
for(const style of ['masculine','feminine'])for(let i=0;i<texts.length;i++){
 const text=texts[i],name=`${style}-${String(i).padStart(2,'0')}.wav`;
 const e=await engine({arguments:['-v',style==='masculine'?'ru+m3':'ru+f3','-s','148','-p',style==='masculine'?'42':'57','-w','line.wav',text]});
 const bytes=e.FS.readFile('line.wav');
 // CLI may leave streaming WAV length placeholders: finalise RIFF/data lengths for browsers.
 const wav=Buffer.from(bytes);wav.writeUInt32LE(wav.length-8,4);if(wav.toString('ascii',36,40)==='data')wav.writeUInt32LE(wav.length-44,40);
 await fs.writeFile(`${directory}/${name}`,wav);bank[text]??={};bank[text][style]=name;
}
await fs.writeFile('src/game/citizen-voice-bank.json',JSON.stringify(bank,null,2)+'\n');
console.log(`Generated ${texts.length*2} original synthesized Russian lines`);
