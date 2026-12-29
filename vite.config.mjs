import {sveltekit} from '@sveltejs/kit/vite';
import {defineConfig,loadEnv} from 'vite';
import {readFile} from 'node:fs/promises';
import {previewApi} from './tooling/preview-api.mjs';
export default defineConfig(async ({command,mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  const preview=command==='serve' && env.MEMBER_PREVIEW==='1';
  const defaults = JSON.parse(await readFile(new URL('./content/story-prompts.json', import.meta.url), 'utf8'));
  let prompts = defaults;
  if (command === 'build' && env.HERON_BUILD_ORIGIN) {
    const url = new URL('/api/config/story-prompts', env.HERON_BUILD_ORIGIN);
    const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error(`Cannot build with Heron story prompts (HTTP ${response.status}). Publish prompts in Manage Content and check the build origin.`);
    const snapshot = await response.json();
    prompts = snapshot?.prompts;
    if (typeof snapshot?.revision !== 'string' || !Array.isArray(prompts) ||
        !prompts.length || prompts.some(prompt => typeof prompt !== 'string' || !prompt.trim())) {
      throw new Error('Heron returned an invalid published story prompt revision.');
    }
    console.log(`Building with Heron story prompts revision ${snapshot.revision}`);
  }
  return {
    define: { __STORY_PROMPTS__: JSON.stringify(prompts) },
    plugins:[sveltekit(),...(preview?[previewApi()]:[])],
    server:{port:5173,strictPort:true,proxy:!preview&&env.HERON_ORIGIN?{
      '/api':{target:env.HERON_ORIGIN,changeOrigin:true},
      '/assets/images/uploads':{target:env.HERON_ORIGIN,changeOrigin:true},
      '/uploads':{target:env.HERON_ORIGIN,changeOrigin:true}
    }:undefined}
  };
});
