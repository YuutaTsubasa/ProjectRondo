import type {MapPoint} from './hudGuide';

/** A north-up view box on the atlas, in its own units: world X and Z flipped, as the map draws them. */
export interface SheetFrame {readonly x:number;readonly y:number;readonly width:number;readonly height:number}

/**
 * The part of the atlas a letter sheet shows: every point, with `margin` metres around them, widened to `aspect`
 * (width ÷ height) and never narrower than `least` metres across, so two houses side by side still read as a street.
 */
export function letterSheetFrame(points:readonly MapPoint[],aspect:number,margin=18,least=90):SheetFrame{
 const xs=points.map(p=>-p.x),ys=points.map(p=>-p.z);
 const left=Math.min(...xs)-margin,right=Math.max(...xs)+margin,top=Math.min(...ys)-margin,bottom=Math.max(...ys)+margin;
 let width=Math.max(right-left,least),height=Math.max(bottom-top,least/aspect);
 if(width/height<aspect)width=height*aspect;else height=width/aspect;
 return {x:(left+right-width)/2,y:(top+bottom-height)/2,width,height};
}
