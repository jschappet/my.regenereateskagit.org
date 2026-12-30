<script lang="ts">
 import {page} from '$app/stores';
 import {api, bootstrap, documents, message, session, signOut} from '$lib/workspace';
 import type {Source} from '$lib/onboarding';
 import MapStory from '$lib/MapStory.svelte';
 import ExperimentMap from '$lib/ExperimentMap.svelte';
 import {sheetId} from '$lib/paper-story.mjs';
 import PaperStory from './spot/PaperStory.svelte';
 import {goto} from '$app/navigation';
 import SpotStory from './spot/SpotStory.svelte';
 import {activities,activityUrl,activityHistory,repeatId,stormingMapEvent} from '$lib/storming-activities.mjs';
 import {shortLink} from './spot/event.mjs';

 const mapEvent = stormingMapEvent;
 let register = !$page.url.searchParams.has('map'), busy = false, sent = false;
 let username = '', email = '', password = '', error = '', copied = false;
 let refresh = 0;
 let typedSheet = '';
 let sharedActivity='';
 $: if(choice || paper || map || share || !$session.profile?.authenticated)sharedActivity='';
 async function submitted(slug:string){
  await goto('/',{replaceState:true});
  sharedActivity=slug;
 }
 $: paper = $page.url.searchParams.has('sheet');
 $: sheet = sheetId($page.url.searchParams.get('sheet'));
 $: readId=$page.url.searchParams.get('read');
 $: map = $page.url.searchParams.has('map');
 $: share = $page.url.searchParams.has('share');
 $: choice = activities.find(item => item.slug === $page.url.searchParams.get('activity'));
 $: storyId=repeatId($page.url.searchParams.get('story'));
 $: historyItems=activityHistory($documents,$session.profile?.user?.id);
 $: completed=new Set(historyItems.filter(story=>story.submitted).map(story=>story.item.slug));
 // Generate a fresh destination on each return to the chooser. History links
 // always keep their original workspace IDs.
 $: nextIds=new Map(Array.from(completed,slug=>[slug,choice?'':crypto.randomUUID()] as const));
 $: reviewer = $session.profile?.roles.some(role => ['reviewer','admin'].includes(role));

 async function authenticate() {
  busy = true;
  error = '';
  try {
   if (register) {
    // TODO(STS-refactor): use the invitation's own onboarding revision.
    const defaults = await api.call<Source[]>('onboarding_defaults');
    const source = defaults?.find(item => item.work_set === (choice?.slug==='experience' ? 'event' : 'landscape'));
    if (!source) throw new Error('This Work Set is unavailable. Please ask the presenter for help.');
    await api.call('register_new_user',{}, {username:username.trim(),email:email.trim(),password,onboarding:{default_id:source.revision}});
    try {
     localStorage.setItem('sts-sheet',sheet);
     localStorage.setItem('sts-activity',choice?.slug ?? '');
     localStorage.setItem('sts-return-until',String(Date.now()+3600000));
    } catch {}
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

<svelte:head><title>Share your story · Regenerate Skagit</title></svelte:head>
<main class:wide={map} class:botanical={!map && !paper && !share}>
 <header><a href="/">✳ Regenerate Skagit</a><a href="/?share">Invite a Friend</a></header>
 {#if share}
  <h1>Choose your Skagit story</h1>
  <img src="/spot-qr.svg" alt="Scan to open the story choices" />
  <p class="link"><a href={shortLink}>my.regenerateskagit.org/</a></p>
  <div class="row wrap">
   <button class="button primary" on:click={copyLink}>{copied ? 'Copied' : 'Copy short link'}</button>
   <a class="button" download href="/spot-qr.svg">Download QR code</a>
  </div>
  <p>Scan to choose one of three stories. Each story starts as a private draft.</p>
 {:else if $session.loading}
  <p role="status">Opening the activity…</p>
 {:else if $session.error}
  <p role="alert">{$session.error}</p><button class="button" on:click={bootstrap}>Try again</button>
 {:else if paper && !sheet}
  <h1>Paper story</h1>
  <form on:submit|preventDefault={()=>goto('/?sheet='+sheetId(typedSheet))}>
   <label>Enter the ID below the QR code<input bind:value={typedSheet} autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX" /></label>
   {#if !sheetId(typedSheet) && (typedSheet.length>=10 || $page.url.searchParams.get('sheet'))}<p role="alert">Check the ID printed on your sheet.</p>{/if}
   <button class="button primary" disabled={!sheetId(typedSheet)}>Continue</button>
  </form>
 {:else if !paper && !map && !choice}
  <h1>Choose your story</h1>
  {#if sharedActivity==='attention'}
   <p class="thanks" role="status">Thank you for sharing what needs attention in your community.</p>
  {:else if sharedActivity==='experience'}
   <p class="thanks" role="status">Thank you for sharing a moment from your day.</p>
  {:else if sharedActivity==='spot'}
   <p class="thanks" role="status">Thank you for sharing a place you care about.</p>
  {/if}
  <p>Pick a place or a moment to share. You can come back for another story.</p>
  <nav aria-label="Choose a story">
   {#each activities as item}
    <a class="choice" href={activityUrl(item,nextIds.get(item.slug))}>
     <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={item.iconPath}/>
     </svg>
     <span><strong>{item.label}</strong>{item.slug==='spot' && completed.has(item.slug)?'Share another place you love.':item.description}{#if completed.has(item.slug)}<small>✓ Submitted</small>{/if}</span>
     <span aria-hidden="true">→</span>
    </a>
   {/each}
  </nav>
  {#if completed.size}
   <section class="history">
    <h2>Your stories</h2>
    {#each historyItems as story}
     <a href={story.href}><strong>{story.title}</strong><span>{story.status.replaceAll('_',' ')}</span></a>
    {/each}
   </section>
  {/if}
  <p><a href="/?sheet">Paper story</a> · Enter your sheet ID to add a photo.</p>
 {:else if !$session.profile?.authenticated}
  <h1>{sheet ? 'Paper story · '+sheet : map ? 'Display the map' : choice?.label}</h1>
  {#if $session.profile?.preview}<p>Sample workspace. Use test credentials only. No verification email is sent.</p>{/if}
  {#if sent}
   <h2>{$session.profile?.preview ? "Sample registration" : "Check your email"}</h2>
   <p>{$session.profile?.preview ? "Preview only. Continue to sign in." : "Verify your account within an hour. Return to this page or scan the code again to sign in."}</p>
   <button class="button primary" on:click={() => { sent=false; register=false; }}>Sign in</button>
  {:else}
   <p>{sheet ? "Register or sign in to link a photo to this sheet." : map ? "Sign in to display approved stories." : choice?.description}</p>
   <div class="row wrap">
    <button class="button" class:primary={register} aria-pressed={register} on:click={() => {register=true;error='';}}>Register</button>
    <button class="button" class:primary={!register} aria-pressed={!register} on:click={() => {register=false;error='';}}>Sign in</button>
   </div>
   <form on:submit|preventDefault={authenticate}>
    <label>Username<input bind:value={username} required maxlength="100" autocomplete="username" autocapitalize="none" /></label>
    {#if register}<label>Email<input type="email" bind:value={email} required autocomplete="email" /></label>{/if}
    <label>Password<input type="password" bind:value={password} required minlength={register?12:1} autocomplete={register?'new-password':'current-password'} aria-describedby={register?'spot-password-hint':undefined} /></label>
    {#if register}<p id="spot-password-hint">Use at least 12 characters.</p>{:else}<a href="/forgot-password/">Forgot password?</a>{/if}
    <button class="button primary" disabled={busy}>{register?'Create account and verify email':'Continue'}</button>
   </form>
  {/if}
 {:else if sheet}
  {#key sheet + $session.profile.user?.id}<PaperStory {sheet} user={$session.profile.user!.id} />{/key}
 {:else if map}
  <div class="row wrap between"><h1>{mapEvent.title} stories</h1><button class="button" on:click={() => refresh++}>Refresh map</button></div>
  {#key refresh}<ExperimentMap presentation {mapEvent} />{/key}
  {#if readId}{#key readId}<MapStory id={readId} />{/key}{/if}
 {:else if choice}
  {#key choice.slug + $session.profile.user?.id + storyId}<SpotStory {submitted} {storyId} user={$session.profile.user!.id} item={choice} />{/key}
 {/if}
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 <footer class="row wrap">
  {#if choice}<a href="/">All stories</a>{/if}
  <a href={map || share ? '/' : '/?map'}>{map || share ? 'Choose a story' : 'Display map'}</a>
  {#if reviewer}<a href="/admin/content/">Approve stories</a>{/if}
  {#if $session.profile?.authenticated}<button class="text-button" on:click={() => signOut().then(bootstrap).catch(cause => error=message(cause))}>Sign out</button>{/if}
 </footer>
</main>
<style>
 main {width:100%;max-width:38rem;min-width:0;margin:auto;padding:1.25rem;overflow-wrap:anywhere}
 main.wide {max-width:78rem}
 @media screen {
  .botanical {
   --side:clamp(5vw,calc((100vw - 38rem) / 2),12rem);
   --edge:clamp(3.5rem,12vw,9rem);
   position:relative;background:#f8f7f2;box-shadow:0 0 .6rem .15rem #f8f7f2;
   width:calc(100% - 2 * var(--side));
   margin-block:var(--edge);
  }
  .botanical::before {
   content:"";position:absolute;pointer-events:none;
   inset:calc(-1 * var(--edge)) calc(-1 * var(--side));
   border-style:solid;border-color:transparent;border-width:var(--edge) max(var(--side),3rem);
   border-image:url('/skagit-botanical.jpg') 210 185 210 185 / 1 / 0 stretch round;
   z-index:-1;
  }
 }
 header,footer {display:flex;flex-wrap:wrap;gap:.5rem 1rem;justify-content:space-between;align-items:center;padding:.75rem 0;border-bottom:1px solid var(--line)}
 footer {border-top:1px solid var(--line);border-bottom:none;margin-top:2rem}
 a,.text-button {font-size:.9rem;font-weight:600;color:#315a42;text-decoration:underline;text-underline-offset:3px}
 h1 {font-size:clamp(2rem,7vw,3rem);letter-spacing:-.03em}
 main :global(.button) {min-height:44px;white-space:normal;font-size:.925rem}
 main :global(label) {font-size:1rem}
 main :global(input),main :global(textarea) {font-size:1rem}
 p {font-size:1rem;color:#415341;line-height:1.55}
 form {display:grid;grid-template-columns:minmax(0,1fr);gap:.8rem}
 form > * {min-width:0}
 img {display:block;margin:auto;width:min(100%,46vh)}
 .link a {font-size:clamp(1.1rem,4vw,1.8rem)}
 .thanks {background:#e5efdc;border-radius:.8rem;padding:1rem;color:#26482e;font-weight:600}
 .choice {display:grid;grid-template-columns:1.65rem 1fr auto;gap:.85rem;align-items:center;padding:1.15rem 1rem;border:1px solid #bccfb6;border-radius:1rem;background:#e5efdc;text-decoration:none;line-height:1.4;font-weight:400;color:#26482e}
 .choice:nth-child(2){background:#fbecd7;border-color:#e6caa7;color:#6a421f}
 .choice:nth-child(3){background:#e1eef0;border-color:#b7d1d6;color:#214955}
 .choice small {display:block;width:fit-content;margin-top:.4rem;padding:.15rem .55rem;border-radius:999px;background:#eee;color:#414141;font-weight:600}
 .history {margin:1.5rem 0}
 .history a {display:flex;justify-content:space-between;gap:1rem;padding:.8rem 0;border-bottom:1px solid var(--line)}
 .history span {flex-shrink:0;text-transform:capitalize}
 .choice strong {display:block;font:600 1.32rem/1.15 var(--serif);margin-bottom:.35rem}
 .choice svg {width:100%;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
 .choice span:last-child {font-size:1.4rem}
 .choice:hover,.choice:focus-visible {outline:2px solid currentColor}
 nav {display:grid;gap:.8rem}
 /* iOS can zoom the whole viewport when a focused field is smaller than 16px. */
 @media(max-width:700px){main :global(input),main :global(textarea){font-size:max(16px,1rem)}}
 @media(max-width:420px){main {padding:.75rem 1rem} .choice{padding:.9rem .8rem;gap:.65rem} footer{margin-top:1rem}}
 @media print {header,footer,.button {display:none}}
</style>
