<script lang="ts">
 export let notes: string;
 $: paragraph = notes.trim().split(/\r?\n[\t ]*\r?\n/, 1)[0]?.replace(/\s+/g, ' ');
</script>

{#if paragraph}
 <p class="fine">{paragraph}</p>
{/if}

<style>
 p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  margin: 0 .45rem .35rem;
 }
</style>
