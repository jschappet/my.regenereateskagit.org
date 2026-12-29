<script lang="ts">
 export let paragraphs: string[] = [
  'Take a moment to relax.',
  'Take a comfortable breath. Notice where you are, and let your attention settle for a moment.'
 ];
</script>

<div class="reflection">
 {#each paragraphs as paragraph}
  <p>{paragraph}</p>
 {/each}
</div>

<style>
 .reflection {margin:1rem 0;padding:1rem;background:#eef4e9;border-radius:.8rem}
 p {font-size:1rem;line-height:1.5;color:#40503e;margin:0}
 p + p {margin-top:.65rem}
</style>
