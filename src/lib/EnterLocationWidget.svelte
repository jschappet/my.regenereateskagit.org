<script lang="ts">
 import EnterLocationMap from './EnterLocationMap.svelte';
 import {addressLocation,intersectionLocation,locationLabel,mapLocation,type EnterLocation} from './enter-location.mjs';

 export let location:EnterLocation='';
 export let disabled=false;
 export let namedOnly=false;
 let addressPinOpen=false;

 let dialog:HTMLDialogElement;
 let trigger:HTMLButtonElement;
 let open=false;
 let mode:'address'|'intersection'|'map'='address';
 let address='',street='',crossStreet='',city='',state='WA';
 let addressPrecision:'city'|'street'='city';
 let mapPrecision:'area'|'pin'='area';
 let latitude:number|undefined,longitude:number|undefined;

 $: selection=mapLocation(latitude,longitude,mapPrecision);
 $: canPlaceNamedLocation=!namedOnly&&mode==='intersection';
 $: namedLocation=mode==='intersection'
  ? intersectionLocation({street,crossStreet,city,state})
  : addressLocation({address,city,state},namedOnly?'street':addressPrecision);
 $: result=mode==='map' ? selection
  : namedLocation&&canPlaceNamedLocation&&selection ? {...namedLocation,mapPoint:selection} : namedLocation;
 $: summary=namedOnly&&typeof location!=='string'&&location.kind==='map'?'':locationLabel(location);

 function edit(){
  const saved=typeof location==='string'?null:location;
  mode=namedOnly&&saved?.kind==='map'?'address':saved?.kind??'address';
  address=typeof location==='string'?location:saved?.kind==='address'?saved.address:'';
  street=saved?.kind==='intersection'?saved.street:'';
  crossStreet=saved?.kind==='intersection'?saved.crossStreet:'';
  city=saved&&saved.kind!=='map'?saved.city:'';
  state=saved&&saved.kind!=='map'?saved.state:'WA';
  addressPrecision=saved?.kind==='address'?saved.precision:'city';
  const point=saved?.kind==='map'?saved:saved?.mapPoint;
  mapPrecision=point?.precision??'area';
  latitude=point?.latitude;
  longitude=point?.longitude;
  addressPinOpen=!!point;
  open=true;
  dialog.showModal();
 }

 function clearPoint(){
  latitude=undefined;
  longitude=undefined;
 }

 function choose(lat:number,lon:number){
  latitude=Number(lat.toFixed(5));
  longitude=Number(lon.toFixed(5));
 }

 function apply(){
  if (!result) return;
  location=result;
  dialog.close();
 }

 function remove(){
  location='';
  dialog.close();
 }
</script>

<div class="location-summary" role="group" aria-label="Location">
 <p>{summary || 'No location saved'}</p>
 <button bind:this={trigger} type="button" class="button" {disabled} on:click={edit}>{summary?'Edit location':'Add location'}</button>
</div>

<dialog class="modal location-dialog" aria-label="Set location" bind:this={dialog}
 on:close={()=>{open=false;trigger.focus();}}
 on:keydown={event=>{
  if(event.key==='Enter' && event.target instanceof HTMLInputElement){
   event.preventDefault();
   apply();
  }
 }}>
 {#if open}
  <h2>Set location</h2>
  <label>Enter location by
   <select bind:value={mode} on:change={clearPoint}><option value="address">Address</option><option value="intersection">Cross streets</option>{#if !namedOnly}<option value="map">Map pin or coordinates</option>{/if}</select>
  </label>
  {#if mode!=='map'}
   {#if mode==='address'}
    <label>Street address{!namedOnly&&addressPrecision==='city'?' (optional)':''}<input type="text" autocomplete="address-line1" bind:value={address} on:input={clearPoint}/></label>
   {:else}
    <div class="location-fields">
     <label>First street<input type="text" bind:value={street} on:input={clearPoint} /></label>
     <label>Cross street<input type="text" bind:value={crossStreet} on:input={clearPoint} /></label>
    </div>
   {/if}
   <div class="location-fields">
    <label>City<input type="text" autocomplete="address-level2" bind:value={city} on:input={clearPoint}/></label>
    <label>State or province<input type="text" autocomplete="address-level1" bind:value={state} on:input={clearPoint}/></label>
   </div>
   {#if mode==='address'&&!namedOnly}
    <label>Preferred publishing precision
     <select bind:value={addressPrecision} on:change={clearPoint}>
      <option value="city">City and state</option><option value="street">Street address</option>
     </select>
    </label>
    <p class="fine">The full address you enter is saved with this preference.</p>
   {/if}
   {#if canPlaceNamedLocation}
    <button type="button" class="button" aria-expanded={addressPinOpen} on:click={()=>{addressPinOpen=!addressPinOpen;}}>{addressPinOpen?'Hide map':selection?'Adjust map pin':'Place intersection on map'}</button>
   {/if}
  {/if}
  {#if mode==='map'||(canPlaceNamedLocation&&addressPinOpen)}
   <label>Detail to save
    <select bind:value={mapPrecision} on:change={clearPoint}>
     <option value="area">Approximate area</option><option value="pin">Exact pin</option>
    </select>
   </label>
   <p class="fine">{mapPrecision==='area'?'Only coordinates rounded to 0.01° are saved, roughly a 1 km grid.':'Pin coordinates are saved to five decimal places.'} Click the Skagit map or enter coordinates below.</p>
   <EnterLocationMap chosen={selection} {choose}/>
   {#if mode!=='map'&&selection}
    <button type="button" class="button" on:click={clearPoint}>Clear map pin</button>
   {/if}
   <div class="location-fields">
    <label>Latitude<input type="number" min="-90" max="90" step="any" bind:value={latitude}/></label>
    <label>Longitude<input type="number" min="-180" max="180" step="any" bind:value={longitude}/></label>
   </div>
  {/if}
  {#if result}<p class="fine" role="status">Will save {locationLabel(result)}</p>{/if}
  <div class="row wrap">
   <button type="button" class="button primary" disabled={!result} on:click={apply}>Use location</button>
   <button type="button" class="button" on:click={()=>dialog.close()}>Cancel</button>
   {#if summary}<button type="button" class="button" on:click={remove}>Remove location</button>{/if}
  </div>
 {/if}
</dialog>

<style>
 .location-summary { display:flex; align-items:center; flex-wrap:wrap; gap:.7rem; }
 .location-summary p { margin:0; overflow-wrap:anywhere; }
 .location-dialog { width:min(34rem,calc(100% - 2rem)); max-height:calc(100dvh - 2rem); overflow:auto; }
 .location-dialog h2 { margin-top:0; }
 .location-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); gap:.6rem; }
</style>
