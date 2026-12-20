import {hasStoryDraft as hasSavedStory} from './story-title.mjs';
import {strToU8,zipSync} from 'fflate';
import {locationLabel} from './enter-location.mjs';
import {markdownImages} from './markdown.mjs';
import {experimentDocuments,labels} from './journey.mjs';

export function slug(text){return text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72)||'experiment';}
export function bundleDocuments(parent,all){return [parent,...experimentDocuments(parent,all)].filter((d,i,a)=>a.findIndex(x=>x.revision.document_id===d.revision.document_id)===i);}
export function documentPaths(parent,docs){
 const paths=new Map([[parent.revision.document_id,'experiment.md']]);
 for(const doc of docs){if(doc.revision.document_id===parent.revision.document_id)continue;
  const base=doc.doc_type.replace(/_/g,'-');
  const same=docs.filter(d=>d.doc_type===doc.doc_type&&d.revision.document_id!==parent.revision.document_id);
  paths.set(doc.revision.document_id,`${base}${same.length>1?'-'+doc.revision.document_id.slice(0,8):''}.md`);
 }return paths;
}
export function markdown(doc,paths,prefix='',rewrite=text=>text){
 const links=(doc.meta?.links??[]).map(link=>({...link,targets:link.targets.map(target=>{
  const path=paths.get(target.document_id);return path?{...target,path:prefix+path,title:target.title||target.document_id}:target;
 })}));
 let privateWorkspace=doc.details??null;try{privateWorkspace=JSON.parse(privateWorkspace);}catch{}
 const {links:_,...meta}=doc.meta??{};
 const record={...meta,document_id:doc.revision.document_id,revision_id:doc.revision.revision_id,
  previous_revision_id:doc.revision.previous_revision_id,schema_version:doc.revision.schema_version,
  type:doc.doc_type,title:doc.title,author:doc.author??'',status:doc.status,revision_number:doc.revision.revision_number,saved_at:doc.revision.saved_at,access_scope:'private',links,
  ...(privateWorkspace?{private_workspace:privateWorkspace}:{})};
 const header=Object.entries(record).map(([k,v])=>`${JSON.stringify(k)}: ${JSON.stringify(v??null)}`).join('\n');
 const body=rewrite(doc.body_md??'');
 const readableLinks=links.flatMap(l=>l.targets.map(t=>{
  const target=t.document_id&&paths.has(t.document_id)?prefix+paths.get(t.document_id):t.url;
  return target?`- ${l.relation.replace(/_/g,' ')}: [${String(t.title||t.document_id||t.url).replace(/[\[\]]/g,'')}](${target})`:'';
 })).filter(Boolean).join('\n');
 return `---\n${header}\n---\n\n# ${doc.title}\n\n${body}${readableLinks?'\n\n## Connections\n\n'+readableLinks:''}\n`;
}
function enterTree(doc){
 const tree=JSON.parse(doc.details??'null');
 if(tree?.version!==1||!Array.isArray(tree.entries)||!Array.isArray(tree.trashedIds)){
  throw new Error('This Idea Tree could not be opened.');
 }
 return tree;
}
export function enterArchiveDocuments(parent,documents){
 return [parent,...documents.filter(doc=>doc.doc_type==='enter_task_note'&&doc.submitted_by===parent.submitted_by
  &&doc.meta?.links?.some(link=>link.relation==='part_of'&&link.targets?.some(target=>
   target.document_id===parent.revision.document_id&&Number.isSafeInteger(target.enter_id))))];
}
function noteEntryId(note,workspace){
 return note.meta.links.filter(link=>link.relation==='part_of').flatMap(link=>link.targets)
  .find(target=>target.document_id===workspace&&Number.isSafeInteger(target.enter_id)).enter_id;
}
const workSetPath=index=>`work-sets/work-set-${index+1}.md`;
const storyPath=index=>`stories/story-${index+1}.md`;

export function enterArchivePaths(parent,docs){
 const id=parent.revision.document_id;
 const paths=new Map([[id,'workspace.md']]);
 for(const note of docs.slice(1))paths.set(note.revision.document_id,`notes/enter-${noteEntryId(note,id)}-${note.revision.document_id.slice(0,8)}.md`);
 return paths;
}

export function enterArchivePreview(parent,docs){
 const tree=enterTree(parent);
 return [...enterArchivePaths(parent,docs).values(),...(tree.commits??[]).flatMap((commit,index)=>
  hasSavedStory(commit)?[workSetPath(index),storyPath(index)]:[workSetPath(index)])];
}

const heading=text=>String(text??'').replace(/\s+/g,' ').trim();
const image=(url,alt)=>url?`![${heading(alt).replace(/[\[\]]/g,'')}](<${url.replace(/[<>]/g,part=>encodeURIComponent(part))}>)`:'';

function writeEnterFiles(parent,docs,paths,files,rewrite){
 const tree=enterTree(parent);
 const entries=new Map(tree.entries.map(entry=>[entry.id,entry]));
 const trash=new Set(tree.trashedIds);
 const name=id=>heading(entries.get(id)?.interest)||`Enter ${id}`;
 const notes=new Map(docs.slice(1).map(note=>[noteEntryId(note,parent.revision.document_id),paths.get(note.revision.document_id)]));
 const children=new Map();
 for(const entry of entries.values()){
  const parentId=entries.has(entry.parentId)?entry.parentId:null;
  if(!children.has(parentId))children.set(parentId,[]);
  children.get(parentId).push(entry);
 }
 const visited=new Set();
 function visit(entry,depth=0){
  if(visited.has(entry.id))return [];
  visited.add(entry.id);
  const label=`${name(entry.id)} · ${trash.has(entry.id)?'Trash':entry.status}`;
  return [`${'  '.repeat(depth)}- [${label.replace(/[\[\]]/g,'')}](#enter-${entry.id})`,...(children.get(entry.id)??[]).flatMap(child=>visit(child,depth+1))];
 }
 const outline=[...(children.get(null)??[]).flatMap(entry=>visit(entry)),...tree.entries.flatMap(entry=>visit(entry))];
 const sections=tree.entries.map(entry=>[
  `<a id="enter-${entry.id}"></a>\n## ${name(entry.id)}`,
  entry.location&&locationLabel(entry.location),
  entry.tags?.length?`Tags: ${entry.tags.join(', ')}`:'',
  entry.notes,
  ...new Set([entry.md_body,entry.body_md].filter(body=>body&&body!==entry.notes)),
  notes.has(entry.id)?`[Private task notes](${notes.get(entry.id)})`:'',
  ...(entry.photos??[]).map(photo=>image(photo.url,photo.description))
 ].filter(Boolean).join('\n\n'));
 const commitments=(tree.commits??[]).map((commit,index)=>{
  const title=heading(commit.name)||name(commit.startingEnterId);
  const started=hasSavedStory(commit);
  const results=(commit.results??[]).map(result=>[
   `## ${name(result.entryId)} · ${result.status==='done'?'Completed':result.status==='postponed'?'Postponed':'In Progress'}`,
   result.completedOn?`Completed ${result.completedOn}`:'',
   result.actualMinutes!=null?`${result.actualMinutes} minutes`:'',
   result.notes, image(result.beforePhoto,'Before'),image(result.afterPhoto,'After')
  ].filter(Boolean).join('\n\n'));
  const timing=[commit.timing?.startDate&&`Start: ${commit.timing.startDate}`,
   commit.timing?.endDate&&`Due: ${commit.timing.endDate}`,
   commit.timing?.estimatedMinutes!=null&&`Estimated effort: ${commit.timing.estimatedMinutes} minutes`].filter(Boolean);
  files[workSetPath(index)]=strToU8(rewrite([
   `# ${title}`,`[Starting Enter](../workspace.md#enter-${commit.startingEnterId})`,...timing,
   started?`[Story](../${storyPath(index)})`:'',...results
  ].filter(Boolean).join('\n\n'),'../'));
  if(started)files[storyPath(index)]=strToU8(rewrite([
   commit.storyTitle?.trim() ? `# ${heading(commit.storyTitle)}` : '',
   commit.storyMarkdown?.trim() || (commit.storyTitle?.trim() ? '' : `# ${title}`),
   commit.storyLocation&&locationLabel(commit.storyLocation),
   commit.storyTags?.length?`Tags: ${commit.storyTags.join(', ')}`:''
  ].filter(Boolean).join('\n\n'),'../'));
  return `- [${title.replace(/[\[\]]/g,'')}](${workSetPath(index)})${started?` · [Story](${storyPath(index)})`:''}`;
 });
 return [parent.body_md,'## Enter tree',outline.join('\n'),...(commitments.length?['## Work sets',commitments.join('\n')]:[]),...sections]
  .filter(Boolean).join('\n\n');
}

function attachmentUrls(doc,origin,warnings){
 const strings=[];function visit(value){if(typeof value==='string')strings.push(value);else if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')Object.values(value).forEach(visit);}
 visit(doc.meta?.attachments);visit(doc.meta?.images);
 const scan=text=>{for(const photo of markdownImages(text))strings.push(photo.url);};
 scan(doc.body_md);
 if(doc.doc_type==='enter_workspace'){
  const tree=enterTree(doc);
  for(const entry of tree.entries){
   for(const photo of entry.photos??[])strings.push(photo.url);
   for(const text of [entry.notes,entry.md_body,entry.body_md])scan(text);
  }
  for(const commit of tree.commits??[]){
   scan(commit.storyMarkdown);
   for(const result of commit.results??[]){
    scan(result.notes);
    if(result.beforePhoto)strings.push(result.beforePhoto);
    if(result.afterPhoto)strings.push(result.afterPhoto);
   }
  }
 }
 const urls=[];
 for(const value of strings){try{const url=new URL(value,origin);if(url.origin===origin&&['/uploads/','/assets/'].some(p=>url.pathname.startsWith(p)))urls.push(url.href);else if(/^(?:https?:|[./]|uploads\/|assets\/)/.test(value))warnings.push(`Attachment remains an external reference: ${value}`);}catch{}}
 return [...new Set(urls)];
}
export const buildExperimentArchive=options=>buildArchive(options,false);
export const buildEnterArchive=options=>buildArchive(options,true);

async function buildArchive({parent,documents,client,history=false,origin,fetchAttachment=fetch,onProgress=(_message)=>{}},enter){
 const docs=enter?enterArchiveDocuments(parent,documents):bundleDocuments(parent,documents);
 const paths=enter?enterArchivePaths(parent,docs):documentPaths(parent,docs);
 const files={},warnings=[];
 const snapshots=[];
 const snapshot=(doc,path)=>({doc,path,prefix:'../'.repeat(path.split('/').length-1)});
 for(const doc of docs){
  const path=paths.get(doc.revision.document_id);
  onProgress(`Collecting ${labels[doc.doc_type]||doc.doc_type}…`);
  snapshots.push(snapshot(doc,path));
  if(history){const versions=await client.call('content_history',{id:doc.id});
   for(const revision of versions??[]){const old=await client.call('content_revision',{id:doc.id,revision_id:revision.revision_id});if(!old)throw new Error('A historical revision could not be loaded.');
    snapshots.push(snapshot(old,`history/${path.slice(0,-3)}/${String(revision.revision_number).padStart(4,'0')}-${revision.revision_id}.md`));
   }
  }
 }
 const assets=new Map();
 for(const {doc} of snapshots)for(const url of attachmentUrls(doc,origin,warnings))if(!assets.has(url)){
  let filename=new URL(url).pathname.split('/').pop()||'file';try{filename=decodeURIComponent(filename);}catch{}filename=filename.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,128);
  const path=`attachments/${String(assets.size+1).padStart(3,'0')}-${filename}`;
  assets.set(url,path);onProgress(`Collecting attachment ${assets.size}…`);
  const response=await fetchAttachment(url,{credentials:'same-origin'});
  if(!response.ok)throw new Error(`An attachment could not be downloaded (${response.status}). Nothing has been exported.`);
  files[path]=new Uint8Array(await response.arrayBuffer());
 }
 const rewrite=(text,prefix)=>{
  text=text.replace(/(!\[[^\]]*\]\(<?)([^\s)>]+)([^)]*\))/g,(match,start,url,end)=>{
   try{const found=assets.get(new URL(url,origin).href);return found?start+prefix+found+end:match;}catch{return match;}
  });
  for(const [url,local] of assets){
   const replacement=prefix+local;
   const relative=new URL(url).pathname;
   text=text.split(url).join(replacement).split(relative).join(replacement);
  }
  return text;
 };
 for(const {doc,path,prefix} of snapshots){
  const update=value=>{
   if(typeof value!=='string')return value;
   try{const found=assets.get(new URL(value,origin).href);if(found)return prefix+found;}catch{}
   return value;
  };
  const portable=JSON.parse(JSON.stringify(doc),(key,value)=>{
   if(enter&&key==='details'&&doc.doc_type==='enter_workspace'){
    return JSON.stringify(JSON.parse(value,(_,part)=>typeof part==='string'?rewrite(update(part),prefix):part));
   }
   return update(value);
  });
  if(enter&&doc===parent)portable.body_md=writeEnterFiles(doc,docs,paths,files,rewrite);
  files[path]=strToU8(markdown(portable,paths,prefix,text=>rewrite(text,prefix)));
 }
 if(await client.has('content_work_markdown'))for(const doc of docs){
  onProgress('Collecting work records…');const log=await client.call('content_work_markdown',{id:doc.id});
  if(log)files[doc===parent?'work-log.md':`work/${paths.get(doc.revision.document_id)}`]=strToU8(log);
 }
 files['README.md']=strToU8(`# ${parent.title}\n\nThis is your private RAFT ${enter?'Idea Tree':'experiment'} archive. Start with [${paths.get(parent.revision.document_id)}](${paths.get(parent.revision.document_id)}).\n\nEach Markdown document includes its permanent ID, saved revision, and relationships in YAML frontmatter. Files can be read and edited without Heron. Links to documents outside this folder remain as permanent references.\n\n${history?'The history folder contains complete saved revisions.\n\n':''}Attachments are stored locally in attachments/. Sharing this folder shares its private contents.\n${warnings.length?'\n## References not downloaded\n\n'+[...new Set(warnings)].map(w=>'- '+w).join('\n')+'\n':''}`);
 files['export.json']=strToU8(JSON.stringify({schema_version:1,exported_at:new Date().toISOString(),...(enter?{workspace_id:parent.revision.document_id}:{experiment_id:parent.revision.document_id}),documents:docs.map(d=>({document_id:d.revision.document_id,path:paths.get(d.revision.document_id),revision_id:d.revision.revision_id})),history,attachments:[...assets.values()],warnings},null,2));
 onProgress('Preparing your folder…');
 return {warnings:[...new Set(warnings)],bytes:zipSync(files,{level:6}),filename:`${slug(parent.title)}.zip`,files:Object.keys(files)};
}
