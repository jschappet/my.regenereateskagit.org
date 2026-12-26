<script lang="ts">
 import {sheetId} from '$lib/paper-story.mjs';
 import {activities,activityUrl} from '$lib/storming-activities.mjs';
 import {onMount} from 'svelte';
 import {page} from '$app/stores';
 import {api, message, session} from '$lib/workspace';
 import {myWorkSet, type Source} from '$lib/onboarding';
 import Instructions from '$lib/Instructions.svelte';
 import {taskUrl} from '../enter/task/tasks';

 const params = $page.url.searchParams;
 const invited = params.has('invitation');
 const invitation_id = params.get('invitation') ?? '';
 let login = params.get('verified') === '1';
 // TODO(STS-refactor): carry the event destination on the verified invitation instead.
 let returnToSpot = false;
 let error = params.has('error') ? 'This verification link is invalid or expired. Check your latest email.' : '';
 let username = '', email = '', password = '', passcode = '';
 let busy = false, sent = false;
 let choices: Source[] = [];
 let selected: Source | undefined;

 onMount(() => {
  if (login && !invited) {
   try { returnToSpot = Number(localStorage.getItem('sts-return-until')) > Date.now(); } catch {}
  }
  if (!invited && !login && !error) void loadChoices();
 });

 async function loadChoices() {
  busy = true;
  try {
   const items = await api.call<Source[]>('onboarding_defaults');
   choices = items?.filter(item => item.tag === 'onboarding-default') ?? [];
   if (!choices.length) throw new Error('No starting Work Sets are available. Please try again later.');
  } catch (e) { error = message(e); }
  finally { busy = false; }
 }

 async function openExisting() {
  const mine = await myWorkSet();
  if (!mine || mine.source.invitation_id !== invitation_id) {
   throw new Error('This account did not start with this invitation. Sign in with the account you used to join.');
  }
  window.location.replace(taskUrl(mine.document, 1));
 }

 async function unlock() {
  busy = true;
  error = '';
  try {
   const source = await api.call<Source>('onboarding_preview', {}, {invitation_id, passcode});
   if (!source || source.invitation_id !== invitation_id) throw new Error('Check your invitation and passcode.');
   if ($session.profile?.authenticated) await openExisting();
   else selected = source;
  } catch (e) { error = message(e); }
  finally { busy = false; }
 }

 async function submit() {
  error = '';
  busy = true;
  try {
   if (login) {
    const result = await api.call<{onboarded:boolean}>('login', {}, new URLSearchParams({username:username.trim(), password}));
    if (invited && !result?.onboarded) await openExisting();
    else if (returnToSpot) {
     let destination='/spot/';
     try {
      const slug=localStorage.getItem('sts-activity');
      const sheet=sheetId(localStorage.getItem('sts-sheet'));
      destination=sheet ? '/spot/?sheet='+sheet : activityUrl(activities.find(item=>item.slug===slug));
      localStorage.removeItem('sts-return-until');
      localStorage.removeItem('sts-activity');
      localStorage.removeItem('sts-sheet');
     } catch {}
     window.location.replace(destination);
    } else window.location.replace('/todos/');
   } else if (selected) {
    const onboarding = invited ? {invitation_id, passcode} : {default_id:selected.revision};
    await api.call('register_new_user', {}, {username:username.trim(), email:email.trim(), password, onboarding});
    sent = true;
    passcode = '';
   }
  } catch (e) { error = message(e); }
  finally { busy = false; password = ''; }
 }
</script>

<svelte:head><title>Join · Regenerate Skagit</title><meta name="robots" content="noindex"/></svelte:head>
<main class="recovery-page">
 <a href="/" class="eyebrow">Regenerate Skagit · Raft</a>
 <section class="panel">
 {#if sent}
  <h1>Check your email</h1>
  <p role="status">We sent a verification link to {email}. Open it within an hour, then sign in to find your Work Set in Todo List.</p>
 {:else if invited && !selected}
  <h1>Open your invitation</h1>
  {#if invitation_id}
   <form on:submit|preventDefault={unlock}>
    <label>Invitation passcode<input type="password" autocomplete="off" bind:value={passcode} required maxlength="72"/></label>
    <button class="button primary" disabled={busy || $session.loading}>Open Work Set</button>
   </form>
  {:else}<p role="alert">The invitation ID is missing. Ask the sender for the full link.</p>{/if}
 {:else if !login && $session.profile?.authenticated}
  <h1>You’re signed in</h1><a href="/todos/">Open Todo List</a>
 {:else if login || selected}
  <h1>{login ? 'Sign in' : 'Create your account'}</h1>
  {#if login && !invited}<p>Email verified. Sign in to open {returnToSpot ? 'your Skagit story' : 'your Todo List'}.</p>{/if}
  {#if selected}<Instructions source={selected}/>{/if}
  <form on:submit|preventDefault={submit}>
   <label>Username<input required maxlength="100" autocomplete="username" bind:value={username}/></label>
   {#if !login}<label>Email<input type="email" required maxlength="254" autocomplete="email" bind:value={email}/></label>{/if}
   <label>Password<input required type="password" autocomplete={login ? 'current-password' : 'new-password'} minlength={login ? 1 : 12} bind:value={password}/></label>
   {#if !login}<small>Use at least 12 characters, up to 72 bytes.</small>{/if}
   <button class="button primary" disabled={busy}>{login ? 'Sign in' : 'Join and verify email'}</button>
  </form>
  {#if invited}
   <button class="text-button" disabled={busy} on:click={() => {login = !login; error = ''; password = '';}}>{login ? 'Create an account' : 'Already joined? Sign in'}</button>
  {:else if !login}
   <button class="text-button" disabled={busy} on:click={() => {selected = undefined; error = '';}}>Choose another Work Set</button>
  {/if}
 {:else if !params.has('error')}
  <h1>Choose your first Work Set</h1>
  <p>You’ll get a private copy for your notes, photos and story.</p>
  {#if busy}<p role="status">Loading Work Sets…</p>{/if}
  {#each choices as item}
   <button class="panel choice" on:click={() => selected = item}><strong>{item.title}</strong><span>{item.instructions[0]}</span></button>
  {/each}
 {/if}
 {#if error}<p role="alert" class="alert">{error}</p>{/if}
 {#if login && !invited}<a class="text-link" href="/spot/">Storming the Sound — choose a story</a>{/if}
 <a class="text-link" href="/">Back to workspace</a>
 </section>
</main>
<style>
 form, .choice { display:grid; gap:.8rem; }
 .choice { width:100%; cursor:pointer; text-align:left; margin:1rem 0; color:inherit; }
 .choice:hover, .choice:focus-visible { border-color:currentColor; }
 .choice span { line-height:1.5; }
 .text-link { display:block; margin-top:1.5rem; }
</style>
