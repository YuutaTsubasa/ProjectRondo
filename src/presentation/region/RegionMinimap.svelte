<script lang="ts">
 import {REGION_TRAILS,REGION_MAP_PLACES,REGION_TARGETS} from '../../domain/region/regionLayout';
 import {LINE_MAP} from '../../domain/railway/islandLine';
 import {CITY_LOTS,CITY_STREETS,CITY_TERRACES} from '../../domain/city/cityPlan';
 import type {RegionPoint} from '../../domain/region/regionObjectives';
 import {minimapOffset} from '../hud/hudNavigation';
 import atlas from '../../content/regionAtlas.json';
 import continent from '../../content/continentAtlas.json';
 import type {HudGuide,MapPoint} from './hudGuide';
 let {position,heading=0,playerHeading=180,navigationId,guide=null,letters=[]}:{position:RegionPoint;heading?:number;playerHeading?:number;navigationId:string|null;guide?:HudGuide|null;letters?:readonly MapPoint[]}=$props();
 const id=$props.id();
 const zoom=1.7;
 let atlasFailed=$state(false);
 // The beacon the HUD distance, compass and prompt all measure to.
 const target=$derived(guide??REGION_TARGETS.find(p=>p.id===navigationId));
 const marker=$derived(target?minimapOffset(position,target,67/zoom):null);
</script>
<div class="minimap" role="img" aria-label="附近地圖，北方朝上">
 <svg viewBox="-88 -88 176 176" aria-hidden="true">
  <defs><clipPath id={id}><circle r="76"/></clipPath></defs>
  <circle r="83" class="outer"/><circle r="78" class="ring"/>
  <g clip-path={`url(#${id})`}>
   <circle r="76" class="water"/>
   <g transform={`scale(${zoom}) translate(${position.x} ${position.z})`}>
    {#if !atlasFailed}
     <!-- The whole continent, coarser, under the city's own map. -->
     <image class="atlas-photo" href={`${continent.image}?v=${continent.sha256.slice(0,12)}`} x={-continent.bounds.maxX} y={-continent.bounds.maxZ} width={continent.bounds.maxX-continent.bounds.minX} height={continent.bounds.maxZ-continent.bounds.minZ}/>
     <image class="atlas-photo" href={`${atlas.image}?v=${atlas.sha256.slice(0,12)}`} x={-atlas.bounds.maxX} y={-atlas.bounds.maxZ} width={atlas.bounds.maxX-atlas.bounds.minX} height={atlas.bounds.maxZ-atlas.bounds.minZ} onerror={()=>atlasFailed=true}/>
    {:else}<g transform="scale(-1 -1)">
    <path d="M210 400H-96V300L-72 205-46 125V50L-60-22-80-63-73-166-83-225-67-275-20-300H210Z" class="land"/>
    {#each CITY_TERRACES as terrace}<polygon points={terrace.outline.join(' ')} class="town"/>{/each}
    {#each CITY_STREETS as street}<polyline points={street.line.join(' ')} class="road"/>{/each}
    {#each REGION_TRAILS as trail}<polyline points={trail.map(([x,z])=>`${x},${z}`).join(' ')} class="road"/>{/each}
    {#each CITY_LOTS as lot}<polygon points={lot.outline.join(' ')} class="building"/>{/each}
   </g>{/if}
   </g>
   <circle r="76" fill="#142137" opacity=".2"/>
   <g transform={`scale(${zoom}) translate(${position.x} ${position.z})`}>
    <polygon points={LINE_MAP.map(([x,z])=>`${-x},${-z}`).join(' ')} class="rail"/>
    {#each REGION_MAP_PLACES.filter(p=>p.id!==navigationId) as p}<circle cx={-p.x} cy={-p.z} r="1.7" class="place"/>{/each}
    {#each letters as p}<rect x={-p.x-1.6} y={-p.z-1.1} width="3.2" height="2.2" class="letter"/>{/each}
   </g>
   <g class="camera-heading" transform={`rotate(${heading})`}><path d="M0 0-31-55Q0-69 31-55Z" class="vision"/></g>
   <g class="player-heading" transform={`rotate(${playerHeading})`}><path d="m0-8 5 14-5-3-5 3Z" class="player"/></g>
   <!-- Letters beyond the rim stay on it, pointing the way, so the whole round shows at once. -->
   {#each letters.filter(p=>Math.hypot(p.x-position.x,p.z-position.z)>67/zoom) as p}{@const edge=minimapOffset(position,p,67/zoom)}<rect x={edge.x*zoom-2.6} y={edge.y*zoom-1.8} width="5.2" height="3.6" class="letter far"/>{/each}
   {#if marker}<g transform={`translate(${marker.x*zoom} ${marker.y*zoom})`}><path d="m0-7 7 7-7 7-7-7Z" class="target"/><circle r="2" fill="white"/></g>{/if}
  </g>
  <path d="M-82 0h4M78 0h4M0 78v4" class="ticks"/><text y="-77" class="north">N</text>
 </svg>

</div>
<style>
 .rail{fill:none;stroke:#e9c46a;stroke-width:1.6;opacity:.85}
 .atlas-photo{filter:grayscale(.9) brightness(.58)}
 .minimap{width:170px;position:relative;filter:drop-shadow(0 2px 8px #132e4240)}svg{display:block;width:100%;overflow:visible}.outer{fill:#172d4018;stroke:#effaff70;stroke-width:.6}.ring{fill:none;stroke:#f3f9ffd9;stroke-width:.7}.water{fill:#142a42c9}.land{fill:#344557;stroke:#758aa1;stroke-width:1.3}.town{fill:#273543}.road{fill:none;stroke:#b0b8bd;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}.building{fill:#81909c;stroke:#b6c2cb;stroke-width:.6}.place{fill:#cad9e4}.letter{fill:#f2c64a;stroke:#fff6d8;stroke-width:.4}.letter.far{stroke:#23406e;stroke-width:.7}.vision{fill:#64a4ff20;stroke:none}.player{fill:#c5eeff;stroke:#448cff;stroke-width:1.5;filter:drop-shadow(0 0 4px #508cff)}.target{fill:#3c73ff;stroke:#d2efff;stroke-width:1.3}.ticks{stroke:#e5f3ff;stroke-width:.6}.north{fill:white;font:400 11px var(--font-body);text-anchor:middle}
</style>
