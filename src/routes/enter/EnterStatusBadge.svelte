<script lang="ts">
 import type { EnterStatus } from './entry-status';
 export let status: EnterStatus;
 export let href: string | undefined = undefined;
 export let linkLabel = "In Progress: open current work set";
</script>

{#if status === 'In Progress' && href}
 <a data-status={status} {href} aria-label={linkLabel}>{status}</a>
{:else}
 <span data-status={status}>{status}</span>
{/if}

<style>
 [data-status] {
  display: inline-block;
  padding: .1rem .45rem;
  border: 1px solid currentColor;
  border-radius: 1rem;
  font-size: .8rem;
  font-weight: 650;
  vertical-align: middle;
 }
 a { text-decoration: underline; }
 [data-status="Active"] { background: #e4efe0; color: #305531; }
 [data-status="In Progress"] { background: #e3effb; color: #234e77; }
 [data-status="Closed"] { background: #eceef0; color: #414853; }
 [data-status="Completed"] { background: #d9efea; color: #15594c; }
 [data-status="Pending"] { background: #fff0c9; color: #684a11; }
 [data-status="Shared"] { background: #eee5f7; color: #5d3876; }
</style>
