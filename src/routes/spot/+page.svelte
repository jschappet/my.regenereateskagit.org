<script lang="ts">
 import {page} from '$app/stores';
 import {api, bootstrap, message, session, signOut} from '$lib/workspace';
 import type {Source} from '$lib/onboarding';
 import ExperimentMap from '$lib/ExperimentMap.svelte';
 import SpotStory from './SpotStory.svelte';
 import {activity, shortLink} from './event.mjs';

 let register = false, busy = false, sent = false;
 let username = '', email = '', password = '', error = '', copied = false;
 let refresh = 0;
 $: map = $page.url.searchParams.has('map');
 $: share = $page.url.searchParams.has('share');
 $: reviewer = $session.profile?.roles.some(role => ['reviewer','admin'].includes(role));

 async function authenticate() {
  busy = true;
  error = '';
  try {
   if (register) {
    // TODO(STS-refactor): use the invitation's own onboarding revision.
    const defaults = await api.call<Source[]>('onboarding_defaults');
    const source = defaults?.find(item => item.work_set === 'landscape');
    if (!source) throw new Error('The landscape Work Set is unavailable. Please ask the presenter for help.');
    await api.call('register_new_user',{}, {username:username.trim(),email:email.trim(),password,onboarding:{default_id:source.revision}});
    try { localStorage.setItem('sts-return-until',String(Date.now()+3600000)); } catch {}
    sent = true;
   } else {
    await api.call('login',{},new URLSearchParams({username:username.trim(),password}));
    api.invalidateCapabilities();
    await bootstrap();
   }
   password = '';
  } catch (cause) { error = message(cause); }
  finally { busy = false; }
 }

 async function copyLink() {
  try { await navigator.clipboard.writeText(shortLink); copied = true; }
  catch { error = 'Select and copy the link above.'; }
 }
</script>

<svelte:head><title>Storming the Sound · Regenerate Skagit</title></svelte:head>
<main class:wide={map}>
 <header><a href="/spot/">✳ Regenerate Skagit</a><a href="/spot/?share">Share activity</a></header>
 <p class="event">Storming the Sound</p>
 {#if share}
  <h1>{activity}</h1>
  <img src="/spot-qr.svg" alt="Scan to open the favorite spot activity" />
  <p class="link"><a href={shortLink}>my.regenerateskagit.org/spot/</a></p>
  <div class="row wrap">
   <button class="button primary" on:click={copyLink}>{copied ? 'Copied' : 'Copy short link'}</button>
   <a class="button" download href="/spot-qr.svg">Download QR code</a>
  </div>
  <p>Everyone gets the same instructions and a private place to write.</p>
 {:else if $session.loading}
  <p role="status">Opening the activity…</p>
 {:else if $session.error}
  <p role="alert">{$session.error}</p><button class="button" on:click={bootstrap}>Try again</button>
 {:else if !$session.profile?.authenticated}
  <h1>{activity}</h1>
  {#if $session.profile?.preview}<p>Sample workspace. Use test credentials only. No verification email is sent.</p>{/if}
  {#if sent}
   <h2>{$session.profile?.preview ? "Sample registration" : "Check your email"}</h2>
   <p>{$session.profile?.preview ? "Preview only. Continue to sign in." : "Verify your account within an hour. Return to this page or scan the code again to sign in."}</p>
   <button class="button primary" on:click={() => { sent=false; register=false; }}>Sign in</button>
  {:else}
   <p>Write a few sentences, choose a spot and send your story for map review.</p>
   <div class="row wrap">
    <button class="button" class:primary={!register} aria-pressed={!register} on:click={() => {register=false;error='';}}>Sign in</button>
    <button class="button" class:primary={register} aria-pressed={register} on:click={() => {register=true;error='';}}>Register</button>
   </div>
   <form on:submit|preventDefault={authenticate}>
    <label>Username<input bind:value={username} required maxlength="100" autocomplete="username" autocapitalize="none" /></label>
    {#if register}<label>Email<input type="email" bind:value={email} required autocomplete="email" /></label>{/if}
    <label>Password<input type="password" bind:value={password} required minlength={register?12:1} autocomplete={register?'new-password':'current-password'} /></label>
    {#if register}<p>Use at least 12 characters, up to 72 bytes.</p>{:else}<a href="/forgot-password/">Forgot password?</a>{/if}
    <button class="button primary" disabled={busy}>{register?'Create account and verify email':'Continue'}</button>
   </form>
  {/if}
 {:else if map}
  <div class="row wrap between"><h1>Skagit stories</h1><button class="button" on:click={() => refresh++}>Refresh map</button></div>
  {#key refresh}<ExperimentMap presentation />{/key}
 {:else}
  <h1>{activity}</h1>
  {#key $session.profile.user?.id}<SpotStory user={$session.profile.user!.id} />{/key}
 {/if}
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 <footer class="row wrap">
  <a href={map || share ? '/spot/' : '/spot/?map'}>{map || share ? 'Open activity' : 'Display map'}</a>
  {#if reviewer}<a href="/admin/content/">Approve stories</a>{/if}
  {#if $session.profile?.authenticated}<button class="text-button" on:click={() => signOut().catch(cause => error=message(cause))}>Sign out</button>{/if}
 </footer>
</main>
<style>
 main {max-width:38rem;margin:auto;padding:1.25rem;overflow-wrap:anywhere}
 main.wide {max-width:78rem}
 header,footer {display:flex;justify-content:space-between;align-items:center;padding:.75rem 0;border-bottom:1px solid var(--line)}
 footer {border-top:1px solid var(--line);border-bottom:none;margin-top:2rem}
 a,.text-button {font-size:.9rem;font-weight:600;color:#315a42;text-decoration:underline;text-underline-offset:3px}
 .event {margin:2rem 0 .5rem;font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;font-weight:700}
 h1 {font-size:clamp(2rem,7vw,3rem);letter-spacing:-.03em}
 main :global(.button) {min-height:44px;white-space:normal;font-size:.925rem}
 main :global(label) {font-size:1rem}
 main :global(input),main :global(textarea) {font-size:1rem}
 p {font-size:1rem;color:#415341;line-height:1.55}
 form {display:grid;gap:.8rem}
 img {display:block;margin:auto;width:min(100%,46vh)}
 .link a {font-size:clamp(1.1rem,4vw,1.8rem)}
 @media print {header,footer,.button {display:none}}
</style>
