<script lang="ts">
 import { setContext } from 'svelte';
 import { writable } from 'svelte/store';
 import { defaultFilters } from './commitments';

 // Keep the overview intact while navigating between Work Sets and subtasks.
 setContext('todo-view', writable({
  filters: defaultFilters(), expanded: new Set<string>(), showCompleted: false, filtersOpen: false
 }));
</script>

<slot />
