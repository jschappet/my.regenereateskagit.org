<script lang="ts">
 import {onDestroy} from 'svelte';
 import {mapLocation,type MapLocation} from '$lib/enter-location.mjs';
 import StreetPicker from './StreetPicker.svelte';
 import {locate} from './lookup.mjs';

 export let address:string;
 export let point:MapLocation|null;
 type Result={pin:MapLocation,label:string};
 let pin=point;
 let matches:Result[]=[];
 let status='';
 let pending:AbortController|undefined;
 let timer:ReturnType<typeof setTimeout>;
 function cancel(){
  clearTimeout(timer);
  pending?.abort();
  pending=undefined;
 }
 onDestroy(cancel);
 function changed(){
  cancel();
  point=pin=null;
  status='';
  matches=[];
  timer=setTimeout(()=>{if(address.trim().length>=5)void search();},1100);
 }
 function choose(result:Result){
  pin=result.pin;
  point=mapLocation(pin.latitude,pin.longitude,'area');
  status=result.label;
 }
 async function search(){
  cancel();
  if(!address.trim())return;
  const controller=new AbortController();
  pending=controller;
  const timeout=setTimeout(()=>controller.abort(),15000);
  status='Finding your spot…';
  matches=[];
  try{
   const results=await locate(address.trim(),controller.signal);
   if(pending!==controller)return;
   matches=results;
   if(matches.length)choose(matches[0]);
   else status='No clear match. Include the town after a comma or try a nearby intersection.';
  }catch{
   if(pending===controller)status='Couldn’t reach the address service. Try again.';
  }finally{
   clearTimeout(timeout);
   if(pending===controller)pending=undefined;
  }
 }
</script>

<form on:submit|preventDefault={search}>
 <label>Give the park address or nearby intersection.
  <input type="text" bind:value={address} on:input={changed} enterkeyhint="search"
   maxlength="180" placeholder="Main St & Fairhaven Ave, Burlington" aria-describedby="lookup-note" />
 </label>
 <p id="lookup-note">Enter a public place only. Photon or Overpass looks it up using OpenStreetMap. Only the approximate area appears on the public map.</p>
 <button class="button" disabled={!address.trim() || !!pending}>Show on map</button>
</form>
<p role="status">{status}</p>
{#if matches.length>1}
 <label>Matching places
  <select value={pin} on:change={e=>choose(matches[e.currentTarget.selectedIndex])}>
   {#each matches as result}<option value={result.pin}>{result.label}</option>{/each}
  </select>
 </label>
{/if}
<StreetPicker point={pin} preview />
<style>
 p {font-size:.875rem;color:#34553e;margin:.5rem 0}
 label,input,select {display:block;width:100%;min-width:0;font-size:1rem}
</style>
