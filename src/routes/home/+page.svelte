<script lang="ts">
 import WorkspaceShortcuts from '$lib/WorkspaceShortcuts.svelte';
</script>

<svelte:head><title>Idea Trees · Regenerate Skagit</title></svelte:head>

<div class="landing">
 <h1>Idea Trees</h1>
 <div class="panel">
  <WorkspaceShortcuts />
 </div>
</div>

<style>
 .landing { width: min(100%, 52rem); margin: 0 auto; }
 h1 { margin: 0 0 1rem; }
</style>
