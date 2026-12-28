<script lang="ts">
 import {onMount} from 'svelte';
 import {goto} from '$app/navigation';

 // Printed QR codes and previously shared story links use the old path.
 onMount(()=>{
  void goto('/'+location.search+location.hash,{replaceState:true});
 });
</script>

<p role="status">Opening your story…</p>
