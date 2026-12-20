<script lang="ts">
 import {api, message} from './workspace';
 import type {Draft} from './types';
 export let draft: Draft;
 export let workSet: string;
 let link = '', passcode = '', error = '', busy = false;
 async function share() {
  busy = true;
  error = '';
  try {
   const result = await api.call<{invitation_id:string; passcode:string}>('onboarding_share', {}, {
    document:draft.revision.document_id, revision:draft.revision.revision_id, work_set:workSet
   });
   if (!result) throw new Error('Could not create an invitation.');
   link = new URL('/join/?invitation=' + encodeURIComponent(result.invitation_id), location.origin).href;
   passcode = result.passcode;
  } catch (e) { error = message(e); }
  finally { busy = false; }
 }
</script>

<details class="panel">
 <summary>Share this Work Set</summary>
 <p>Recipients can read the selected task titles and details from this revision. Review them before sharing. Your results, photos and story stay private.</p>
 {#if link}
  <label>Invitation link<input readonly value={link}/></label>
  <label>Passcode · send separately<input readonly value={passcode}/></label>
 {:else}
  <button type="button" class="button secondary" disabled={busy} on:click={share}>Create invitation</button>
 {/if}
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
</details>
