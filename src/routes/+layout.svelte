<script lang="ts">
 import {onMount} from 'svelte';import {page} from '$app/stores';import {beforeNavigate} from '$app/navigation';
 import '../app.css';import Icon from '$lib/Icon.svelte';import SignIn from '$lib/SignIn.svelte';import CreateDialog from '$lib/CreateDialog.svelte';
 import {documents,session,bootstrap,signOut,message,toast,workspaceError,dirtyEditor} from '$lib/workspace';
 import {canSubmitIssue, publicReportEmail, supportEmail} from '$lib/problem-report.mjs';
 import ProblemReport from '$lib/ProblemReport.svelte';
 import WorkspaceShortcuts from '$lib/WorkspaceShortcuts.svelte';
 import NewWorkspaceDialog from './enter/NewWorkspaceDialog.svelte';
 let newWorkspaceDialog: NewWorkspaceDialog;
 let mobile=false,sidebarCollapsed=false,logoutError='';
 let mounted = false, bootstrapped = false;
 const mainNavigation = [
  {path:'/enter/', label:'Idea Trees', icon:'library'},
  {path:'/todos/', label:'Todo list', icon:'check'},
  {path:'/experiments/', label:'Map', icon:'target'},
  {path:'/exports/', label:'Take your work', icon:'download'}
 ];
 const moreNavigation = [
  {path:'/home/', label:'My Workspace', icon:'home'},
  {path:'/feed/', label:'Feed', icon:'clock'},
  {path:'/timesheet/', label:'Timesheet', icon:'clock'},
  {path:'/library/', label:'My Library', icon:'library'},
  {path:'/connections/', label:'Connections', icon:'graph'}
 ];
 const navigation = [...mainNavigation, ...moreNavigation];
 function isCurrent(path: string, pathname: string) {
  return pathname.startsWith(path);
 }
 $: publicPage = $page.url.pathname === '/' || ['/spot/','/join/','/invitations','/shares','/view','/forgot-password','/reset-password'].some(path=>$page.url.pathname.startsWith(path));
 $: tagPreview = $page.url.pathname === '/tag-widget/';
 $: landingPage = $page.url.pathname === '/home/';
 $: enterPage = $page.url.pathname.startsWith('/enter/');
 $: phase = workspacePhase($page.url);
 $: showHeaderShortcuts = landingPage || !!phase;

 function workspacePhase(url: URL) {
  const path = url.pathname.replace(/\/$/, '');
  if (path === '/enter') return 'dreaming';
  if (['/todos', '/todos/task', '/enter/do', '/enter/task', '/enter/commit'].includes(path)) return 'doing';
  if (path === '/experiments' && !url.searchParams.get('id')) return 'mapping';
  return undefined;
 }

 onMount(() => { mounted = true; });
 $: if (mounted && !tagPreview && !bootstrapped) {
  bootstrapped = true;
  void bootstrap();
 }
 beforeNavigate(()=>{mobile=false;});
 async function logout(){if($dirtyEditor&&!confirm('Sign out without saving? The local recovery copy will be removed.'))return;logoutError='';try{await signOut();mobile=false;}catch(e){logoutError=message(e);}}
 $: guidePage=['/tutorial/','/glossary/','/ideas/new/'].includes($page.url.pathname);
 $: directReporting=canSubmitIssue($session.profile,publicPage || tagPreview || guidePage);
 $: section=navigation.find(n=>isCurrent(n.path, $page.url.pathname))?.label||(guidePage?($page.url.pathname==='/tutorial/'?'Tutorial':$page.url.pathname==='/glossary/'?'Glossary':'Start a new Idea'):$page.url.pathname.startsWith('/ledger')?'Ledger':$page.url.pathname.startsWith('/admin/')?'Administration':'Experiment workspace');
 $: experiment=$page.url.pathname.replace(/\/$/,'')==='/experiments'
  ? $documents.find(doc=>doc.doc_type==='experiment'&&doc.revision.document_id===$page.url.searchParams.get('id'))
  : undefined;
 $: readOnly=$page.url.searchParams.get('read')==='1';
 $: sharing=$page.url.searchParams.get('share')==='1';
 function shareLink(url:URL,sharing:boolean){
  const params=new URLSearchParams(url.searchParams);
  params.delete('read');
  if(sharing)params.delete('share');else params.set('share','1');
  return `?${params}`;
 }
 function overviewLink(url:URL,readOnly:boolean){
  const params=new URLSearchParams(url.searchParams);
  params.delete('share');
  if(readOnly)params.delete('read');else params.set('read','1');
  return `?${params}`;
 }
 $: initials=($session.profile?.user?.display_name||'You').split(' ').map(n=>n[0]).slice(0,2).join('');
</script>
<svelte:head><title>My workspace · Regenerate Skagit</title><meta name="description" content="A private place to follow your interests, try small experiments, and keep what you learn."/></svelte:head>
{#if $page.status === 500 || tagPreview || publicPage}<slot/>{:else if guidePage&&!$session.profile?.authenticated}
 <main>
  <nav class="row wrap guide-nav" aria-label="Raft guides">
   <a class="text-link" href="/home/">Workspace</a>
   <a class="text-link" href="/tutorial/">Tutorial</a>
   <a class="text-link" href="/glossary/">Glossary</a>
  </nav>
  <slot/>
 </main>
{:else if $session.loading}<div class="initial-loading"><span class="brand-mark">✳</span><p>Opening your workspace…</p></div>
{:else if $session.error}<main class="connection-state"><span class="brand-mark">✳</span><h1>Let’s get you connected.</h1><p>We couldn’t open your workspace.</p><p class="fine">{$session.error}</p><button class="button primary" on:click={bootstrap}>Try again<Icon name="arrow" size={17}/></button></main>
{:else if !$session.profile?.authenticated}<SignIn/>
{:else}
 <div class="app-frame" class:sidebar-collapsed={sidebarCollapsed}><aside id="workspace-sidebar" class:mobile-open={mobile} class="sidebar"><a class="brand" href="/home/"><span class="brand-mark">✳</span><div>regenerate<span>SKAGIT · YOUR WORKSPACE</span></div></a><div class="sidebar-section">A LITTLE SPACE TO EXPLORE</div><nav aria-label="Main navigation">
   {#each mainNavigation as item (item.path)}
    {@const active = isCurrent(item.path, $page.url.pathname)}
    <a href={item.path} class:active aria-current={active ? 'page' : undefined}><Icon name={item.icon} size={19}/>{item.label}</a>
   {/each}
  </nav>
 <details class="more-menu" open={guidePage||$page.url.pathname.startsWith('/ledger')||$page.url.pathname.startsWith('/admin/')}>
  <summary>More</summary>
  <nav aria-label="More tools">

   {#each moreNavigation as item (item.path)}
    {@const active = isCurrent(item.path, $page.url.pathname)}
    <a href={item.path} class:active aria-current={active ? 'page' : undefined}><Icon name={item.icon} size={19}/>{item.label}</a>
   {/each}

   <a href="/tutorial/" class:active={$page.url.pathname==='/tutorial/'}>Tutorial</a><a href="/glossary/" class:active={$page.url.pathname==='/glossary/'}>Glossary</a><a href="/ledger/" class:active={$page.url.pathname.startsWith('/ledger')}><Icon name="graph" size={17}/>Ledger</a>{#if $session.profile.roles.some(role => role === 'admin' || role === 'reviewer')}<a href="/admin/content/" class:active={$page.url.pathname.startsWith('/admin/content/')}>Manage Content</a>{/if}{#if $session.profile.roles.includes('admin')}<a href="/admin/uploads/" class:active={$page.url.pathname.startsWith('/admin/uploads/')}>Uploads</a><a href="/admin/drafts/" class:active={$page.url.pathname.startsWith('/admin/drafts')}>Draft administration</a>{/if}</nav></details><div class="sidebar-note"><span class="small-leaf"><Icon name="leaf" size={23}/></span><p>Big interests.<br/><em>Small, real steps.</em></p><a href="https://regenerateskagit.org/">Out in the community ↗</a></div><div class="account"><span class="avatar">{initials}</span><div><strong>{$session.profile.user?.display_name||'Your account'}</strong><span>Personal workspace</span></div><button class="icon-button" aria-label="Sign out" on:click={logout}><Icon name="logout" size={17}/></button></div>{#if logoutError}<p class="alert">{logoutError}</p>{/if}</aside>
 <div class="app-main" data-phase={phase}><header class="topbar" class:experiment-topbar={!!experiment} class:shortcut-topbar={showHeaderShortcuts}><div class="row topbar-context"><button class="icon-button mobile-toggle" aria-label={mobile?"Hide navigation":"Show navigation"} aria-controls="workspace-sidebar" aria-expanded={mobile} on:click={()=>mobile=!mobile}><Icon name="menu"/></button><button class="icon-button desktop-toggle" aria-label={sidebarCollapsed?"Show navigation":"Hide navigation"} title={sidebarCollapsed?"Show navigation":"Hide navigation"} aria-controls="workspace-sidebar" aria-expanded={!sidebarCollapsed} on:click={()=>sidebarCollapsed=!sidebarCollapsed}><Icon name="menu"/></button>{#if experiment}<h1 class="topbar-experiment-title" title={experiment.title}>{experiment.title}</h1>{:else}<span class="topbar-title">{landingPage ? 'Idea Trees' : phase === 'mapping' ? 'Map' : section}</span>{/if}</div>{#if showHeaderShortcuts}<WorkspaceShortcuts placement="header" currentPath={$page.url.pathname} />{/if}{#if !showHeaderShortcuts}<div class="row topbar-actions">{#if enterPage}<a class="button secondary compact" href="/home/"><Icon name="home" size={16}/>Home</a>{/if}{#if $session.profile.preview}<span class="preview-badge">Sample workspace</span>{/if}<span class="private-badge"><Icon name="lock" size={13}/> Private by default</span>{#if experiment}<a class="button secondary compact" href={overviewLink($page.url,readOnly)}>{readOnly?(experiment.meta?.workflow_version===2?'Back to editor':'Back to notes'):'Read-only view'}</a>{/if}{#if experiment?.meta?.workflow_version===2}<a class="button secondary compact" href={shareLink($page.url,sharing)}>{sharing?'Back to notes':'Invite or share'}</a>{/if}<button class="button primary compact" type="button" aria-haspopup="dialog" on:click={() => newWorkspaceDialog.open()}><Icon name="plus" size={16}/>New Workspace</button></div>{/if}</header>
 <main class="main-content" class:experiment-content={!!experiment}>{#if $workspaceError}<div class="alert" role="alert">{$workspaceError}</div>{/if}<slot/></main><footer class="app-footer"><span>Rooted in curiosity. Connected through learning.</span><span>RAFT · Regenerate Skagit</span>{#if directReporting}<ProblemReport/>{/if}</footer>{#if !showHeaderShortcuts}<NewWorkspaceDialog bind:this={newWorkspaceDialog}/>{/if}</div></div>{#if $toast}<div class="toast" role="status"><Icon name="check" size={17}/>{$toast}</div>{/if}
{/if}
{#if $page.status !== 500 && !directReporting && (publicPage || tagPreview || !$session.loading)}
 <footer class="public-report">Report a problem by email at <a class="text-link" href={publicReportEmail($page.url.href)}>{supportEmail}</a></footer>
{/if}
{#if $page.status !== 500 && !tagPreview && $session.profile?.authenticated}<CreateDialog/>{/if}


<style>
 @media (max-width: 390px) {
  .topbar:not(.shortcut-topbar) { height:auto; min-height:67px; padding:.5rem; }
  .topbar-actions { flex-wrap:wrap; justify-content:flex-end; }
 }
 .public-report { padding:1.5rem; text-align:center; font-size:.875rem; overflow-wrap:anywhere; }
 .shortcut-topbar { flex-wrap: wrap; height: auto; min-height: 78px; gap: .5rem 1rem; padding-block: .6rem; }
 .shortcut-topbar .topbar-actions { flex-wrap: wrap; }
 @media (max-width: 700px) {
  .shortcut-topbar { min-height: 67px; }
 }
 .guide-nav { max-width: 52rem; margin: 0 auto; padding: 1.5rem 1.5rem 0; }
</style>
