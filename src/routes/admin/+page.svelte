<script lang="ts">
 import { session } from '$lib/workspace';
 $: roles = $session.profile?.roles ?? [];
 $: admin = roles.includes('admin');
 $: reviewer = admin || roles.includes('reviewer');
</script>

<svelte:head><title>Administration · Regenerate Skagit</title></svelte:head>

<div class="page-heading"><h1>Administration</h1></div>
{#if reviewer}
 <div class="row wrap">
  <a class="button primary" href="/admin/content/">Manage Content</a>
  {#if admin}<a class="button" href="/admin/uploads/">Uploads</a><a class="button" href="/admin/drafts/">Draft administration</a>{/if}
 </div>
{:else}
 <p class="panel">This page requires administrator or reviewer access for this site.</p>
{/if}
