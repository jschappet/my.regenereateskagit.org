<script lang="ts">
 import { documents, loadingDocuments, session } from '$lib/workspace';
 import CommittedWork from '../CommittedWork.svelte';
</script>

<CommittedWork taskPage documents={$documents} loading={$loadingDocuments} userId={$session.profile?.user?.id} />
