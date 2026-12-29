<script>
  import { page } from '$app/stores';
  import { supportEmail } from '$lib/problem-report.mjs';
</script>

<svelte:head>
  <title>Error {$page.status} | Regenerate Skagit</title>
</svelte:head>

<main>
  {#if $page.status === 500}
    <strong>Regenerate Skagit · Error 500</strong>
    <h1>We couldn’t load this page.</h1>
    <p>Something went wrong on our end. Try again in a moment or head back to the home page.</p>
    <a class="home" href="/" data-sveltekit-reload>Back to home</a>
    <p class="help">If this keeps happening, email <a href="mailto:{supportEmail}">{supportEmail}</a> with the time you saw the error and what you were trying to do.</p>
  {:else}
    <h1>{$page.status}</h1>
    <p>{$page.error?.message}</p>
  {/if}
</main>

<style>
  main { max-width: 35rem; margin: 10vh auto; padding: 1.5rem; font-size: 1.15rem; line-height: 1.55; }
  strong { color: var(--green); font-size: 1rem; }
  h1 { font: bold clamp(2.3rem, 7vw, 3.5rem)/1.1 var(--serif); margin: 1rem 0; }
  .home { display: inline-block; background: var(--green); color: white; padding: .8rem 1.4rem; border-radius: 2rem; font-weight: 600; }
  .help { margin-top: 2rem; font-size: 1rem; }
  .help a { text-decoration: underline; overflow-wrap: anywhere; }
</style>
