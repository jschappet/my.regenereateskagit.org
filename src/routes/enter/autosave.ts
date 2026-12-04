import { beforeNavigate, goto } from '$app/navigation';
import { onDestroy } from 'svelte';

export function useAutosave(hasChanges: () => boolean, save: () => Promise<boolean>) {
 let timer: ReturnType<typeof setTimeout> | undefined;
 let saving: Promise<boolean> | undefined;
 let leaving = false;

 async function flush() {
  clearTimeout(timer);
  while (saving || hasChanges()) {
   saving ??= save().finally(() => { saving = undefined; });
   if (!await saving) return false;
  }
  return true;
 }

 beforeNavigate(navigation => {
  if (!saving && !hasChanges()) return;
  navigation.cancel();
  if (navigation.willUnload || !navigation.to || leaving) return;

  const { to, type, delta } = navigation;
  leaving = true;
  void flush().then(async saved => {
   if (!saved) return;
   if (type === 'popstate') history.go(delta);
   else await goto(to.url);
  }).finally(() => { leaving = false; });
 });

 onDestroy(() => clearTimeout(timer));

 return {
  flush,
  schedule(pending: boolean, failed: boolean) {
   clearTimeout(timer);
   if (pending && !failed) timer = setTimeout(() => { void flush(); }, 600);
  }
 };
}
