<script lang="ts">
 export let placement: 'body' | 'header' = 'body';
 export let currentPath = '';

 const shortcuts = [
  { href: '/enter/', phase: 'dreaming', label: 'Idea Trees', description: 'Build out your dream todo list' },
  { href: '/todos/', phase: 'doing', label: 'Todo List', description: 'Finish active work' },
  { href: '/experiments/', phase: 'mapping', label: 'Map', description: 'See the map we have built together.' }
 ];
</script>

<nav aria-label={placement === 'body' ? 'Explore your workspace' : 'Workspace shortcuts'}
 class:header={placement === 'header'}>
 <ul>
  {#each shortcuts as shortcut (shortcut.href)}
   <li data-phase={shortcut.phase}>
    <a class="button primary" class:compact={placement !== 'body'} href={shortcut.href} aria-current={currentPath === shortcut.href ? 'page' : undefined}>{shortcut.label}</a>
    {#if placement === 'body'}<p>{shortcut.description}</p>{/if}
   </li>
  {/each}
 </ul>
</nav>

<style>
 ul { list-style: none; margin: 0; padding: 0; }
 li { display: grid; grid-template-columns: minmax(7rem, 13rem) 1fr; align-items: center; gap: clamp(.65rem, 3vw, 1.5rem); padding: 1.15rem 0; }
 li + li { border-top: 1px solid var(--line); }
 a { justify-content: center; min-height: 44px; border-radius: 5px; text-align: center; }
 p { margin: 0; font-size: 1rem; }
 nav.header ul { display: flex; flex-wrap: wrap; gap: .5rem; }
 nav.header li { display: block; padding: 0; border: 0; }
 nav.header a { white-space: nowrap; }
 nav.header a[aria-current="page"] { text-decoration: underline; text-underline-offset: .2em; }
 @media (max-width: 480px) {
  li { grid-template-columns: 7rem 1fr; }
  nav.header a { padding-inline: .6rem; }
 }
</style>
