type Point = {x:number;z:number};
/** Compass degrees of a world direction: north is +Z and east is -X. */
export const compassHeading = (x:number,z:number) => (Math.atan2(-x,z)*180/Math.PI+360)%360;
export const bearingTo = (from:Point,to:Point) => compassHeading(to.x-from.x,to.z-from.z);
export const relativeBearing = (bearing:number,heading:number) => ((bearing-heading)%360+540)%360-180;
/** SVG offset with north up and east right. */
export function minimapOffset(from:Point,to:Point,radius:number):{x:number;y:number} {
 const dx=from.x-to.x,dy=from.z-to.z,length=Math.hypot(dx,dy);
 const scale=length>radius?radius/length:1;
 return {x:dx===0?0:dx*scale,y:dy===0?0:dy*scale};
}
