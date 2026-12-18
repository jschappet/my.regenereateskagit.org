<script lang="ts">
 export let taskCount: number;
 export let completedCount: number;

 $: branchCount = Math.min(taskCount, 24);
 $: foliageCount = taskCount ? Math.round(branchCount * completedCount / taskCount) : 0;
 $: branches = Array.from({ length: branchCount }, (_, index) => {
  // Alternate sides and work upward so the silhouette stays balanced at low counts.
  const side = index % 2 ? 1 : -1;
  const tier = Math.floor(index / 2);
  const height = tier / Math.max(1, Math.ceil(branchCount / 2) - 1);
  const x = 160 + side * (73 - height * 48 + (tier % 3) * 7);
  const y = 83 - height * 58;
  const joint = 122 - height * 62;
  return {
   x,
   y,
   path: `M160 ${joint} Q${160 + side * 20} ${joint - 5} ${x} ${y}`
  };
 });
</script>

<svg viewBox="0 0 320 180" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
 <rect width="320" height="180" fill="#e9f4f8" />
 <path d="M0 152 Q83 137 161 152 T320 150 V180 H0Z" fill="#d6e9e9" />
 <path d="M126 154 Q154 152 159 144 Q165 151 194 154" fill="none" stroke="#91adab" stroke-width="1.5" />
 <g fill="none" stroke-linecap="round" stroke="#397a83">
  <path d="M160 151 Q156 104 160 51" stroke-width="4" />
  {#each branches as branch}
   <path d={branch.path} stroke-width="2" />
  {/each}
 </g>
 {#each branches.slice(0, foliageCount) as {x,y}}
  <g fill="#5a895e">
   <ellipse cx={x} cy={y} rx="10" ry="6" transform={`rotate(-28 ${x} ${y})`} />
   <ellipse cx={x+4} cy={y-7} rx="7" ry="4" fill="#78a46c" />
  </g>
 {/each}
</svg>

<style>
 svg { display: block; width: 100%; height: 100%; }
</style>
