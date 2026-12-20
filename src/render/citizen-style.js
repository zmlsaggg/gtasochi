// Both skinned near actors and vertex-animated distant actors use the same small wardrobe.
export const citizenClothGLSL=`
 float stripe=step(.5,fract(garment.y*22.));
 float checkers=step(.5,fract(garment.x*24.))*step(.5,fract(garment.y*22.));
 float pattern=mix(1.,.78+.22*stripe,step(.5,outfitPattern)*(1.-step(1.5,outfitPattern)));
 pattern*=mix(1.,.80+.20*checkers,step(1.5,outfitPattern)*(1.-step(2.5,outfitPattern)));
 float openJacket=step(2.5,outfitPattern)*(1.-smoothstep(.075,.10,abs(garment.x)));
 vec3 cloth=mix(shirtColor*pattern,vec3(.70,.70,.65),openJacket);
 diffuseColor.rgb=mix(diffuseColor.rgb,pantsColor,legs);
 diffuseColor.rgb=mix(diffuseColor.rgb,cloth,shirt);
`;
