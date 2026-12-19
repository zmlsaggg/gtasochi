// Optional build tool: @gltf-transform/{core,functions,extensions}, meshoptimizer, sharp.
// Inputs are attributed source GLBs; never run on untrusted filesystem paths automatically.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,weld,simplify,join,textureCompress} from '@gltf-transform/functions';
import {MeshoptSimplifier,MeshoptDecoder} from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptSimplifier.ready,MeshoptDecoder.ready]);
const [input,output,ratio='.15']=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.decoder":MeshoptDecoder});
const doc=await io.read(input);
// Embedded authoring cameras/lights are not game scene lighting.
for(const n of doc.getRoot().listNodes()){n.setCamera(null);for(const ext of n.listExtensions())n.setExtension(ext.extensionName,null);}
for(const ext of doc.getRoot().listExtensionsUsed())if(ext.extensionName.includes("meshopt"))ext.dispose();
await doc.transform(dedup(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:Number(ratio),error:.005}),join(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512]}));
await io.write(output,doc);
