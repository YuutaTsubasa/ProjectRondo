/** A point on the region's plan, in world X/Z. */
export interface MapPoint {readonly x:number;readonly z:number}
/** Somewhere the HUD guides to that is not a map place: the compass, minimap and mission line point at it. */
export interface HudGuide extends MapPoint {
 readonly name:string;
 /** What to do there, under the mission title. */
 readonly instruction:string;
}
