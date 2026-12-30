<script>
 import {onMount} from 'svelte';
 import 'maplibre-gl/dist/maplibre-gl.css';
 import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
 import {activities} from './storming-activities.mjs';
 import {api,documents,session} from './workspace';
 import {communityMapPlaces,draftStoryLocations,draftStoryPlaces,validPoint} from './experiment-map.mjs';

 export let presentation = false;
 /** @type {{id:string,title:string,activities?:Array<{slug:string,label:string,color:string,iconPath:string}>,legacyStoryTypes?:string[]}|null} */
 export let mapEvent = null;
 $: legendActivities=mapEvent ? mapEvent.activities??[] : activities;
 const maxZoom=16;
 let container, map, bounds, error='', selected='', width=0, height=0;
 let ready=false, view=0, minZoom=0, zoomLevel=0;
 let community=[], communityError='';
 let hovered='', focused='', hideTimer;
 function hover(key){
  clearTimeout(hideTimer);
  hovered=key;
 }
 function leave(){
  // Allow the pointer to cross the small gap from the pin to its card.
  clearTimeout(hideTimer);
  hideTimer=setTimeout(()=>hovered='',250);
 }
 function dismiss(){
  hovered=focused=selected='';
 }
 function toggle(key){
  if(selected===key)dismiss();
  else selected=key;
 }

 $: stories=presentation ? [] : draftStoryLocations($documents,$session.profile?.user?.id);
 $: reviewedKeys=new Set(community.filter(record=>record.is_mine&&record.story_key&&validPoint(record)).map(record=>record.story_key));
 $: drafts=stories.filter(story=>!reviewedKeys.has(story.publicationKey));
 $: unpinnedStories=drafts.filter(story=>!validPoint(story.point));
 $: ownPlaces=draftStoryPlaces(drafts);
 $: places=[...ownPlaces,...communityMapPlaces(presentation ? community.map(record=>({...record,is_mine:false})) : community,stories,mapEvent)];
 $: current=places.find(place=>place.key===selected);
 $: pins=projectPlaces(ready?map:null,places,width,height,view);

 $: preview=pins.find(pin=>pin.place.key===(hovered || focused || selected));
 $: cover=preview?.place.stories.find(story=>story.image) ?? preview?.place.stories[0];
 $: cardWidth=Math.min(216,Math.max(0,width-16));
 $: cardLeft=preview ? Math.max(8,Math.min(width-cardWidth-8,preview.point[0]-cardWidth/2)) : 0;

 function projectPlaces(map,places,width,height,_view){
  if(!map)return [];
  const offsets=new Map(), counts=new Map();
  for(const place of places){
   const key=place.coordinates.join(',');
   counts.set(key,(counts.get(key)??0)+1);
  }
  return places.map(place=>{
   const [lon,lat]=place.coordinates;
   const {x,y}=map.project(place.coordinates);
   const west=map.project([lon-.005,lat-.005]), east=map.project([lon+.005,lat+.005]);
   const area=place.approximate?[Math.abs(east.x-west.x),Math.abs(east.y-west.y)]:null;
   const coordinateKey=place.coordinates.join(',');
   const offset=offsets.get(coordinateKey)??0;
   offsets.set(coordinateKey,offset+1);
   // Fan out pins at a shared location without changing saved coordinates.
   const count=counts.get(coordinateKey);
   const span=(count-1)*40;
   const start=Math.max(20,Math.min(width-20-span,x-span/2));
   const left=count>1 && x>=16 && x<=width-16 ? start+40*offset : x;
   return {place,area,point:[left,y]};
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
   map.on('click',dismiss);
   map.on('movestart',()=>{hovered='';});
   map.on('move',()=>{zoomLevel=map.getZoom();view+=1;});
   map.on('load',()=>{ready=true;reset();observer.observe(container);});
   map.on('error',event=>{if(!ready&&event.sourceId!=='streets')error='The watershed map couldn’t load.';});
  }).catch(()=>{if(!controller.signal.aborted)error='The watershed map couldn’t load.';});

  api.has('member_experiment_map')
   .then(available=>available?api.call('member_experiment_map'):[])
   .then(records=>{if(!controller.signal.aborted)community=records??[];})
   .catch(()=>{if(!controller.signal.aborted)communityError='Community stories couldn’t load.';});
  return ()=>{clearTimeout(hideTimer);controller.abort();observer.disconnect();map?.remove();};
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

<svelte:window on:keydown={event=>{if(event.key==='Escape' && preview)dismiss();}} />
<section class="panel experiment-map" class:presentation data-phase="mapping" aria-label="Stories and story drafts map">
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
   <button type="button" class="map-pin" class:community={place.community} class:typed={!!place.activity} style:--pin-color={place.activity?.color} class:approximate={!!area && !place.activity} style:width={area && !place.activity ? area[0]+'px' : undefined} style:height={area && !place.activity ? area[1]+'px' : undefined} class:story-pin={place.stories.every(entry=>entry.storyDraft)} style:left={x+'px'} style:top={y+'px'} aria-pressed={selected===place.key}
    aria-label={(place.activity?place.activity.label+', ':'')+(area?'Approximate area: ':place.community?'Others: ':'Mine: ')+place.stories.map(story=>story.title).join(', ')}
    on:pointerenter={event=>{if(event.pointerType==='mouse')hover(place.key);}}
    on:pointerleave={leave}
    on:focus={event=>{if(event.currentTarget.matches(':focus-visible'))focused=place.key;}}
    on:blur={()=>focused=''}
    on:click={()=>toggle(place.key)}>
    {#if place.activity}
     <svg viewBox="0 0 24 24" aria-hidden="true"><path d={place.activity.iconPath}/></svg>
     {#if place.stories.length>1}<span class="pin-count" aria-hidden="true">{place.stories.length}</span>{/if}
    {:else}
     <span aria-hidden="true">{area?'':place.stories.length>1?place.stories.length:place.community?'○':place.stories[0].storyDraft?'✦':'◆'}</span>
    {/if}
   </button>
  {/each}
  {#if preview && cover}
   {#key cover.id}
    <a class="place-preview" href={cover.href} data-sveltekit-noscroll aria-label={'Read story: '+cover.title}
     on:pointerenter={()=>hover(preview.place.key)} on:pointerleave={leave}
     on:focus={()=>focused=preview.place.key} on:blur={()=>focused=''} class:above={preview.point[1]>=height/2}
     style:left={cardLeft+'px'} style:width={cardWidth+'px'}
     style:top={preview.point[1]+(preview.point[1]>=height/2?-22:22)+'px'}
     style:max-height={Math.max(preview.point[1],height-preview.point[1])-30+'px'}>
     {#if cover.image}
      <img src={cover.image} alt="" referrerpolicy="no-referrer" on:error={e=>e.currentTarget.hidden=true} />
     {/if}
     <strong>{cover.title}</strong>
     {#if preview.place.activity}<small style:color={preview.place.activity.color}>{preview.place.activity.label}</small>{/if}
     {#if preview.place.stories.length>1}<small>+{preview.place.stories.length-1} more here</small>{/if}
     <span class="read-link">Read story →</span>
    </a>
   {/key}
  {/if}
  {#if error}<p class="map-status" role="status">{error}</p>
  {:else if !ready}<p class="map-status" role="status">Loading watershed map…</p>{/if}
 </div>

 <div class="map-legend" aria-label="Map legend">
  <span><i class="basin-swatch" aria-hidden="true"></i> Skagit watershed</span>
  {#each legendActivities as item}
   <span><b class="typed" style:--pin-color={item.color}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.iconPath}/></svg></b>{item.label}</span>
  {/each}
  {#if !presentation && places.some(place=>!place.activity && !place.community && !place.stories[0].storyDraft)}<span><b aria-hidden="true">◆</b> Mine</span>{/if}
  {#if stories.some(story=>!story.entry.activity)}<span><b class="story-pin" aria-hidden="true">✦</b> Your story drafts</span>{/if}
  {#if places.some(place=>place.community && !place.activity)}
   <span><b class="community" aria-hidden="true">○</b> {mapEvent ? mapEvent.title : "Others"}</span>
  {/if}
  {#if places.some(place=>place.approximate)}<span>Shaded areas and story pins show approximate locations</span>{/if}
 </div>
 {#if communityError}<p class="fine" role="status">{communityError}</p>{/if}
 {#if current}
  <ul class="map-selection" aria-label="Stories at this location">
   {#each current.stories as story (story.id)}
    <li>
     {#if story.image}<img class="story-thumb" src={story.image} alt="" loading="lazy" referrerpolicy="no-referrer" on:error={e=>e.currentTarget.hidden=true} />{/if}
     <a class="text-link" data-sveltekit-noscroll href={story.href}>{story.title}</a>
     {#if story.storyDraft}<span>Story draft</span>{/if}
     {#if story.location}<span>{story.location}</span>{/if}</li>
   {/each}
  </ul>
 {:else if !places.length&&!unpinnedStories.length}
  <p class="fine">{presentation ? 'Approved '+(mapEvent?.title ?? 'event')+' stories will appear here.' : 'Add a location to a story to see it here.'}</p>
 {/if}
 {#if unpinnedStories.length}
  <div class="map-unmapped">
   <h3>Saved locations without pins</h3>
   <p class="fine">Open a story and choose Review to update its location.</p>
   <ul class="map-selection">
    {#each unpinnedStories as {entry} (entry.id)}
     <li><a class="text-link" href={entry.href}>{entry.title}</a><span>Story draft · {entry.location}</span></li>
    {/each}
   </ul>
  </div>
 {/if}
 <p class="fine map-credit">Watershed boundaries from the <a class="text-link" href="https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer">USGS Watershed Boundary Dataset</a>.</p>
</section>

<style>
 .map-pin.approximate { min-width: 5px; min-height: 5px; padding: 0; border-radius: 1px; background: #38864e55; border: 1px solid #286341; box-shadow: none; }
 .map-pin.community.approximate { background: #f0c84d66; border-color: #8b690d; }

 .presentation .map-pin.approximate { min-width:22px; min-height:22px; border-radius:50%; background:#f0c84daa; border:2px solid #584011; }
 .presentation .map-stage { height:clamp(300px,58vh,850px); }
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
 .map-pin.typed,.map-legend b.typed{display:grid;place-items:center;background:var(--pin-color);color:white;border-color:white;padding:0}
 .map-pin.typed{box-sizing:border-box;width:36px;height:36px;cursor:pointer}
 .typed svg{width:65%;height:65%;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;fill:none}
 .pin-count{position:absolute;right:-6px;top:-7px;border-radius:1rem;min-width:18px;line-height:18px;background:white;color:var(--pin-color);border:1px solid currentColor;font-size:12px}
 .map-pin[aria-pressed="true"]{outline:3px solid #83512c;z-index:1}
 .place-preview{position:absolute;z-index:4;text-decoration:none;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;padding:6px;border:1px solid #d4ddcf;border-radius:12px;background:#fffefa;color:#203e29;box-shadow:0 5px 18px #17392540}
 .read-link{font-size:.85rem;font-weight:600;text-decoration:underline;margin:3px 6px 5px;color:#28533d}
 .place-preview.above{transform:translateY(-100%)}
 .place-preview img{width:100%;height:114px;min-height:0;object-fit:cover;border-radius:7px}
 .place-preview strong{flex:none;margin:7px 6px 4px;font:600 1.05rem/1.2 var(--serif);overflow-wrap:anywhere;display:-webkit-box;line-clamp:2;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
 .place-preview small{margin:0 6px 4px;color:#48654e}
 .story-thumb{width:56px;height:42px;object-fit:cover;border-radius:6px}
 .map-legend{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px;font-size:13px}
 .map-legend span{display:inline-flex;align-items:center;gap:6px}
 .map-legend b{display:inline-grid;place-items:center;border-radius:50%;width:22px;height:22px;background:#286341;color:#fff}
 .map-legend b.community{background:#f4ce51;color:#42330c;border:1px solid #8b690d}
 .map-pin:focus-visible{outline:3px solid #193e35;outline-offset:2px;z-index:2}
 .map-status{position:absolute;inset:40% 16px auto;text-align:center;pointer-events:none}
 .map-selection{list-style:none;padding:0;margin:14px 0 0}
 .map-selection li{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap}
 .map-selection span{color:var(--muted)}
 .map-unmapped{margin-top:18px}
 .map-unmapped h3{margin:0}
 .map-unmapped li{align-items:center;justify-content:space-between}
 .map-credit{margin-bottom:0}
</style>
