<script>
 import {onMount} from 'svelte';
 import {geoMercator,geoPath,pointer,select,zoom,zoomIdentity} from 'd3';

 /** @type {import('./enter-location.mjs').MapLocation | null} */
 export let chosen;
 /** @type {(latitude:number, longitude:number)=>void} */
 export let choose;

 let svg, behavior, geography, projection, width=0, height=0, error='';
 let transform=zoomIdentity;
 $: extent=geography&&{type:'FeatureCollection',features:geography.watersheds.features};
 $: projection=extent&&width>48&&height>48
  ? geoMercator().fitExtent([[14,14],[width-14,height-14]],extent) : null;
 $: path=projection?geoPath(projection):null;
 $: marker=chosen&&projection?transform.apply(projection([chosen.longitude,chosen.latitude])):null;

 onMount(()=>{
  const controller=new AbortController();
  const map=select(svg);
  behavior=zoom().scaleExtent([1,32]).clickDistance(5)
   .filter(event=>event.type==='wheel'?event.ctrlKey||event.metaKey:(!event.ctrlKey&&!event.button))
   .on('zoom',event=>{transform=event.transform;});
  map.call(behavior).on('dblclick.zoom',null);
  fetch('/map/skagit-geography.json',{signal:controller.signal})
   .then(response=>{
    if (!response.ok) throw new Error('Map unavailable');
    return response.json();
   })
   .then(data=>{geography=data;})
   .catch(()=>{if(!controller.signal.aborted)error='The Skagit map couldn’t load. You can still enter coordinates below.';});
  return ()=>{controller.abort();map.on('.zoom',null);};
 });

 function pick(event){
  if (!projection || event.defaultPrevented) return;
  const [longitude,latitude]=projection.invert(transform.invert(pointer(event,svg)));
  choose(latitude,longitude);
 }

 function zoomBy(factor){select(svg).call(behavior.scaleBy,factor);}
 function reset(){select(svg).call(behavior.transform,zoomIdentity);}
</script>

<div class="row wrap map-controls" role="group" aria-label="Map zoom">
 <button class="button" type="button" on:click={()=>zoomBy(1/1.5)} disabled={!path||transform.k<=1} aria-label="Zoom out">−</button>
 <button class="button" type="button" on:click={()=>zoomBy(1.5)} disabled={!path||transform.k>=32} aria-label="Zoom in">+</button>
 <button class="button" type="button" on:click={reset} disabled={!path}>Reset map</button>
</div>
<div class="stage" bind:clientWidth={width} bind:clientHeight={height}>
 <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions (The coordinate fields offer keyboard input.) -->
 <svg bind:this={svg} viewBox={'0 0 '+width+' '+height} aria-label="Skagit watershed map" role="img" on:click={pick}>
  {#if path&&geography}
   <g transform={transform.toString()}>
    {#each geography.watersheds.features as watershed (watershed.id)}
     <path d={path(watershed)} fill="#dce9d2" stroke="#80997d" vector-effect="non-scaling-stroke"/>
    {/each}
    {#each geography.basins.features as basin (basin.id)}
     <path d={path(basin)} fill="none" stroke="#afc0a6" stroke-width=".55" vector-effect="non-scaling-stroke"/>
    {/each}
    <path d={path(geography.rivers)} fill="none" stroke="#669795" stroke-width=".8" vector-effect="non-scaling-stroke"/>
   </g>
   {#each geography.watersheds.features as watershed (watershed.id)}
    {@const [x,y]=transform.apply(path.centroid(watershed))}
    <text {x} {y} text-anchor="middle">{watershed.properties.name}</text>
   {/each}
   {#if marker}
    {#if chosen?.precision==='area'}
     <path class="area" d={path({type:'Polygon',coordinates:[[
      [chosen.longitude-.005,chosen.latitude-.005],[chosen.longitude-.005,chosen.latitude+.005],
      [chosen.longitude+.005,chosen.latitude+.005],[chosen.longitude+.005,chosen.latitude-.005],
      [chosen.longitude-.005,chosen.latitude-.005],
     ]]})} transform={transform.toString()} vector-effect="non-scaling-stroke"/>
    {/if}
    <circle cx={marker[0]} cy={marker[1]} r={chosen?.precision==='area'?4:6} fill="#215744" stroke="white" stroke-width="2"/>
   {/if}
  {/if}
 </svg>
 {#if error}<p role="status">{error}</p>
 {:else if !geography}<p role="status">Loading the Skagit map…</p>{/if}
</div>

<style>
 .map-controls { margin-bottom:.5rem; }
 .stage { position:relative; width:100%; height:clamp(12rem,35vh,20rem); background:#edf3ee; border-radius:.7rem; overflow:hidden; }
 svg { display:block; width:100%; height:100%; cursor:crosshair; }
 svg:active { cursor:grabbing; }
 p { position:absolute; inset:auto .75rem .75rem; margin:0; }
 text { pointer-events:none; font-size:11px; font-weight:650; fill:#234c43; paint-order:stroke; stroke:#edf3ee; stroke-width:3px; }
 .area { fill:#467d7860; stroke:#215744; stroke-width:1.5; }
</style>
