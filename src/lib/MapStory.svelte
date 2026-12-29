<script lang="ts">
 import {onMount} from 'svelte';
 import {goto} from '$app/navigation';
 import {api} from './workspace';
 import {attentionAnswers,attentionQuestions} from './attention-story.mjs';
 import {storyText} from './markdown.mjs';

 export let id:string;
 type Story={id:string;title:string;author?:string;body:string;images:string[]};
 let dialog:HTMLDialogElement;
 let story:Story|null=null;
 let failed=false;

 onMount(()=>{
  dialog.showModal();
  let active=true;
  api.call<Story>('member_experiment_map',{story:id}).then(result=>{
   if(!result || result.id!==id)throw new Error();
   if(active)story=result;
  }).catch(()=>{if(active)failed=true;});
  return ()=>{active=false;dialog.close();};
 });
 function back(){
  void goto('/?map',{replaceState:true,noScroll:true});
 }
</script>

<dialog bind:this={dialog} aria-label="Map story" on:cancel|preventDefault={back}>
 <header><button class="button" on:click={back}>← Back to map</button></header>
 {#if story}
  <article>
   <h1>{story.title}</h1>
   {#if story.author}<p>By {story.author}</p>{/if}
   {#each story.images as image}
    <img src={image} alt={story.title} referrerpolicy="no-referrer" on:error={event=>event.currentTarget.setAttribute('hidden','')} />
   {/each}
   {#if story.body.startsWith('## ' + attentionQuestions[0].heading + '\n')}
    {#each attentionAnswers(story.body) as answer,i}
     {#if answer}<h2>{attentionQuestions[i].heading}</h2><p class="prose">{answer}</p>{/if}
    {/each}
   {:else}
    <p class="prose">{storyText(story.body)}</p>
   {/if}
  </article>
 {:else if failed}
  <p role="alert">This story is unavailable. Return to the map and refresh the stories.</p>
 {:else}
  <p role="status">Opening story…</p>
 {/if}
</dialog>

<style>
 dialog{box-sizing:border-box;width:min(38rem,94vw);max-height:90dvh;padding:0 1.25rem 1.25rem;color:#203e29;background:#fffefa;border:0;border-radius:1rem;overflow-wrap:anywhere;overscroll-behavior:contain}
 dialog::backdrop{background:#10281999}
 header{position:sticky;top:0;padding:1rem 0;background:#fffefa}
 h1{font:600 clamp(1.75rem,6vw,2.5rem)/1.15 var(--serif);margin:.5rem 0}
 img{width:100%;max-height:48dvh;object-fit:contain;border-radius:.6rem}
 .prose{white-space:pre-wrap;font:1.2rem/1.6 var(--serif);color:#27372b}
</style>
