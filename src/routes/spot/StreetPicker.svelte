<script lang="ts">
 import {onMount} from 'svelte';
 import 'maplibre-gl/dist/maplibre-gl.css';
 import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
 import type {Map as StreetMap, Marker} from 'maplibre-gl';
 import {mapLocation,type MapLocation} from '$lib/enter-location.mjs';

 export let preview=false;
 export let point:MapLocation|null;
 const towns:[string,number,number][] = [
  ['Anacortes',48.51,-122.61],['Mount Vernon',48.42,-122.33],['Burlington',48.48,-122.33],
  ['Sedro-Woolley',48.50,-122.24],['Concrete',48.54,-121.75],['La Conner',48.39,-122.50]
 ];
 let container:HTMLDivElement;
 let map:StreetMap|undefined, marker:Marker|undefined;
 let error=false, ready=false;
 let town=towns.find(([,lat,lon])=>point?.latitude===lat && point.longitude===lon)?.[0] ?? '';
 function selectTown(value:string) {
  const location=towns.find(([name])=>name===value);
  if (!location) return;
  point=mapLocation(location[1],location[2],'area');
  map?.jumpTo({center:[location[2],location[1]],zoom:12});
 }
 $: if (marker && map) {
  if(point){
   marker.setLngLat([point.longitude,point.latitude]).addTo(map);
   if(preview)map.jumpTo({center:[point.longitude,point.latitude],zoom:point.precision==='pin'?14:12});
  }else if(preview){
   marker.remove();
   map.jumpTo({center:[-122.31,48.46],zoom:9});
  }
 }

 onMount(()=>{
  let disposed=false;
  const observer=new ResizeObserver(()=>map?.resize());
  void import('maplibre-gl').then(({Map,Marker,NavigationControl,setWorkerUrl})=>{
   if(disposed)return;
   setWorkerUrl(workerUrl);
   map=new Map({
    container,interactive:!preview,center:point?[point.longitude,point.latitude]:[-122.31,48.46],
    zoom:point?12:9,minZoom:7,maxZoom:14,dragRotate:false,pitchWithRotate:false,
    style:{version:8,sources:{streets:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
     tileSize:256,maxzoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}},
     layers:[{id:'streets',type:'raster',source:'streets'}]},
    attributionControl:{compact:false}
   });
   observer.observe(container);
   map.touchZoomRotate.disableRotation();
   if(!preview)map.addControl(new NavigationControl({showCompass:false}));
   map.getCanvas().setAttribute('aria-label','Skagit street map');
   marker=new Marker({color:'#28533d'});
   if(!preview)map.on('click',({lngLat})=>{town='';point=mapLocation(lngLat.lat,lngLat.lng,'area');});
   map.on('error',()=>{error=true;});
   map.on('load',()=>{ready=true;});
  }).catch(()=>{error=true;});
  return ()=>{disposed=true;observer.disconnect();marker?.remove();map?.remove();};
 });
</script>

{#if !preview}
<label>Choose a nearby town
 <select bind:value={town} on:change={event=>selectTown(event.currentTarget.value)}>
  <option value="">Select a town or tap the map</option>
  {#each towns as [name]}<option value={name}>{name}</option>{/each}
 </select>
</label>
{/if}
<div class:preview class="street" bind:this={container}></div>
{#if error}<p role="status">Some streets couldn’t load.{preview?'':' Choose a town above to continue.'}</p>
{:else if !ready}<p role="status">Loading streets…</p>{/if}
{#if point && !preview}<p role="status">Approximate area selected{town ? ' · '+town : ''}</p>{/if}

<style>
 label {display:block;margin:0}
 select {font-size:1rem}
 .street {height:clamp(12rem,35dvh,23rem);margin-top:.75rem;background:#ebefea;border-radius:.8rem}
 .street :global(.maplibregl-ctrl-group button) {height:44px;width:44px}
 .street :global(.maplibregl-canvas) {cursor:crosshair}
 .street.preview :global(.maplibregl-canvas) {cursor:default;touch-action:pan-y}
 p {font-size:.875rem;color:#34553e;margin:.4rem 0}
</style>
