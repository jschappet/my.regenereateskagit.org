<script>
 import {onMount} from 'svelte';
 import 'maplibre-gl/dist/maplibre-gl.css';
 import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
 import {api,documents,session} from './workspace';
 import {documentUrl} from './document-links.mjs';
 import {communityMapPlaces,draftStoryLocations,experimentMapPlaces,unmappedExperimentLocations,validPoint} from './experiment-map.mjs';

 /** @type {import('./types').Draft[]} */
 export let experiments;

 const maxZoom=16;
 let container, map, bounds, error='', selected='', width=0, height=0;
 let ready=false, view=0, minZoom=0, zoomLevel=0;
 let community=[], communityError='';

 $: stories=draftStoryLocations($documents,$session.profile?.user?.id);
 $: reviewedKeys=new Set(community.filter(record=>record.is_mine&&record.story_key&&validPoint(record)).map(record=>record.story_key));
 $: drafts=stories.filter(story=>!reviewedKeys.has(story.publicationKey));
 $: unpinnedStories=drafts.filter(story=>!validPoint(story.point));
 $: ownPlaces=experimentMapPlaces(experiments,$documents,drafts);
 $: places=[...ownPlaces,...communityMapPlaces(community,stories)];
 $: unmapped=unmappedExperimentLocations(experiments,$documents);
 $: current=places.find(place=>place.key===selected);
 $: pins=projectPlaces(ready?map:null,places,width,height,view);

 function projectPlaces(map,places,width,height,_view){
  if(!map)return [];
  const offsets=new Map();
  return places.map(place=>{
   const [lon,lat]=place.coordinates;
   const {x,y}=map.project(place.coordinates);
   const west=map.project([lon-.005,lat-.005]), east=map.project([lon+.005,lat+.005]);
   const area=place.approximate?[Math.abs(east.x-west.x),Math.abs(east.y-west.y)]:null;
   const coordinateKey=place.coordinates.join(',');
   const offset=offsets.get(coordinateKey)??0;
   offsets.set(coordinateKey,offset+1);
   return {place,area,point:[x+(area?0:offset*34),y]};
  }).filter(({point:[x,y]})=>x>=16&&x<=width-16&&y>=16&&y<=height-16);
 }

 function watershedStyle(outline){
  return {
   version:8,
   sources:{
    streets:{
     type:'raster',
     tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
     tileSize:256,
     maxzoom:19,
     attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    },
    watershed:{type:'geojson',data:outline}
   },
   layers:[
    {id:'background',type:'background',paint:{'background-color':'#eef1e9'}},
    {id:'streets',type:'raster',source:'streets'},
    {id:'watershed-outline-halo',type:'line',source:'watershed',paint:{'line-color':'#fff','line-width':5}},
    {id:'watershed-outline',type:'line',source:'watershed',paint:{'line-color':'#435532','line-width':2.5}}
   ]
  };
 }

 onMount(()=>{
  const controller=new AbortController();
  const observer=new ResizeObserver(()=>{
   if(!map)return;
   const atOverview=map.getZoom()<=minZoom+.01;
   map.resize();
   if(atOverview)reset();
  });

  Promise.all([import('maplibre-gl'),fetch('/map/skagit-watershed-outline.geojson',{signal:controller.signal}).then(response=>{
   if(!response.ok)throw new Error('Map geography unavailable');
   return response.json();
  })]).then(([{Map:MapLibre,setWorkerUrl},outline])=>{
   if(controller.signal.aborted)return;
   const [west,south,east,north]=outline.bbox;
   bounds=[[west,south],[east,north]];
   setWorkerUrl(workerUrl);
   map=new MapLibre({
    container,style:watershedStyle(outline),bounds,fitBoundsOptions:{padding:24},maxZoom,
    cooperativeGestures:true,attributionControl:{compact:false},dragRotate:false,pitchWithRotate:false,touchPitch:false
   });
   map.touchZoomRotate.disableRotation();
   map.getCanvas().setAttribute('aria-label','Skagit watershed including the Canadian headwaters');
   map.on('move',()=>{zoomLevel=map.getZoom();view+=1;});
   map.on('load',()=>{ready=true;reset();observer.observe(container);});
   map.on('error',event=>{if(!ready&&event.sourceId!=='streets')error='The watershed map couldn’t load.';});
  }).catch(()=>{if(!controller.signal.aborted)error='The watershed map couldn’t load.';});

  api.has('member_experiment_map')
   .then(available=>available?api.call('member_experiment_map'):[])
   .then(records=>{if(!controller.signal.aborted)community=records??[];})
   .catch(()=>{if(!controller.signal.aborted)communityError='Community stories couldn’t load.';});
  return ()=>{controller.abort();observer.disconnect();map?.remove();};
 });

 function zoomBy(delta){map?.zoomTo(map.getZoom()+delta);}
 function reset(){
  if(!map||!bounds)return;
  map.setMinZoom(0);
  map.fitBounds(bounds,{padding:24,duration:0});
  minZoom=map.getZoom();
  zoomLevel=minZoom;
  map.setMinZoom(minZoom);
  view+=1;
 }
</script>

<section class="panel experiment-map" data-phase="mapping" aria-label="Experiments and story drafts map">
 <div class="map-header">
  <div><h2>Map view</h2><p>Skagit watershed</p></div>
  <div class="map-controls" role="group" aria-label="Map zoom">
   <button type="button" class="button secondary" on:click={()=>zoomBy(-1)} disabled={!ready||zoomLevel<=minZoom+.01} aria-label="Zoom out">−</button>
   <button type="button" class="button secondary" on:click={()=>zoomBy(1)} disabled={!ready||zoomLevel>=maxZoom} aria-label="Zoom in">+</button>
   <button type="button" class="button secondary" on:click={reset} disabled={!ready}>Reset view</button>
  </div>
 </div>

 <div class="map-stage" bind:clientWidth={width} bind:clientHeight={height}>
  <div class="map-canvas" bind:this={container}></div>
  {#each pins as {place,area,point:[x,y]} (place.key)}
   <button type="button" class="map-pin" class:community={place.community} class:approximate={!!area} style:width={area ? area[0]+'px' : undefined} style:height={area ? area[1]+'px' : undefined} class:story-pin={place.experiments.every(entry=>entry.storyDraft)} style:left={x+'px'} style:top={y+'px'} aria-pressed={selected===place.key}
    aria-label={(area?'Approximate area: ':place.community?'Others: ':'Mine: ')+place.experiments.map(experiment=>experiment.title).join(', ')}
    on:click={()=>{selected=selected===place.key?'':place.key;}}>
    <span aria-hidden="true">{area?'':place.experiments.length>1?place.experiments.length:place.community?'○':place.experiments[0].storyDraft?'✦':'◆'}</span>
   </button>
  {/each}
  {#if error}<p class="map-status" role="status">{error}</p>
  {:else if !ready}<p class="map-status" role="status">Loading watershed map…</p>{/if}
 </div>

 <div class="map-legend" aria-label="Map legend">
  <span><i class="basin-swatch" aria-hidden="true"></i> Skagit watershed</span>
  <span><b aria-hidden="true">◆</b> Mine</span>
  {#if stories.length}<span><b class="story-pin" aria-hidden="true">✦</b> Your story drafts</span>{/if}
  <span><b class="community" aria-hidden="true">○</b> Others</span>
  {#if places.some(place=>place.approximate)}<span>Shaded areas indicate approximate locations</span>{/if}
 </div>
 {#if communityError}<p class="fine" role="status">{communityError}</p>{/if}
 {#if current}
  <ul class="map-selection" aria-label="Items at this location">
   {#each current.experiments as experiment (experiment.id)}
    <li><a class="text-link" href={experiment.href??('/experiments/?id='+encodeURIComponent(experiment.id))}>{experiment.title}</a>
     {#if experiment.storyDraft}<span>Story draft</span>{/if}
     {#if experiment.location}<span>{experiment.location}</span>{/if}</li>
   {/each}
  </ul>
 {:else if !ownPlaces.length&&!unmapped.length&&!unpinnedStories.length}
  <p class="fine">Add coordinates to an experiment’s location to see it here.</p>
 {/if}
 {#if unmapped.length || unpinnedStories.length}
  <div class="map-unmapped">
   <h3>Saved locations without pins</h3>
   <p class="fine">Open a location to edit its address and place it on your map.</p>
   <ul class="map-selection">
    {#each unpinnedStories as {entry} (entry.id)}
     <li><a class="text-link" href={entry.href}>{entry.title}</a><span>Story draft · {entry.location}</span></li>
    {/each}
    {#each unmapped as entry (entry.document.revision.document_id+':'+entry.index)}
     <li>
      <a class="text-link" href={documentUrl(entry.document.revision.document_id,$documents)}>{entry.location.name||entry.location.address} · {entry.experiment.title}</a>
     </li>
    {/each}
   </ul>
  </div>
 {/if}
 <p class="fine map-credit">Watershed boundaries from the <a class="text-link" href="https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer">USGS Watershed Boundary Dataset</a>.</p>
</section>

<style>
 .map-pin.approximate { min-width: 5px; min-height: 5px; padding: 0; border-radius: 1px; background: #38864e55; border: 1px solid #286341; box-shadow: none; }
 .map-pin.community.approximate { background: #f0c84d66; border-color: #8b690d; }

 .basin-swatch{display:inline-block;width:.8em;height:.8em;border:2px solid #435532;border-radius:2px}
 .experiment-map{margin-bottom:28px}
 .map-header{display:flex;justify-content:space-between;align-items:end;gap:12px;flex-wrap:wrap;margin-bottom:14px;padding:10px 12px;border-radius:6px;background:var(--phase-surface);border-inline-start:3px solid var(--phase-accent)}
 h2{margin:0 0 4px}
 .map-header p{margin:0;color:var(--muted)}
 .map-controls{display:flex;gap:6px;flex-wrap:wrap}
 .map-controls .button{min-width:42px;min-height:42px;padding:6px 12px}
 .map-stage{position:relative;overflow:hidden;border:1px solid #c8d8d0;border-radius:9px;background:#dce9e5;height:clamp(290px,43vw,490px)}
 .map-canvas{position:absolute;inset:0}
 .map-pin{position:absolute;transform:translate(-50%,-50%);width:36px;height:36px;border:2px solid #fff;border-radius:50%;background:#286341;color:#fff;font-weight:700;box-shadow:0 2px 5px #193e3550}
 .map-pin.story-pin,.map-legend b.story-pin{background:#286341;color:#fff}
 .map-pin.community{background:#f4ce51;color:#42330c;border-color:#8b690d}
 .map-pin[aria-pressed="true"]{outline:3px solid #83512c;z-index:1}
 .map-legend{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px;font-size:13px}
 .map-legend span{display:inline-flex;align-items:center;gap:6px}
 .map-legend b{display:inline-grid;place-items:center;border-radius:50%;width:22px;height:22px;background:#286341;color:#fff}
 .map-legend b.community{background:#f4ce51;color:#42330c;border:1px solid #8b690d}
 .map-pin:focus-visible{outline:3px solid #193e35;outline-offset:2px;z-index:2}
 .map-status{position:absolute;inset:40% 16px auto;text-align:center;pointer-events:none}
 .map-selection{list-style:none;padding:0;margin:14px 0 0}
 .map-selection li{display:flex;gap:6px 16px;flex-wrap:wrap}
 .map-selection span{color:var(--muted)}
 .map-unmapped{margin-top:18px}
 .map-unmapped h3{margin:0}
 .map-unmapped li{align-items:center;justify-content:space-between}
 .map-credit{margin-bottom:0}
</style>
