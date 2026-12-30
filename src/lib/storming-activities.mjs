// Keep the original spot key and commit ID so existing stories still open.
export const eventId = 'storming-the-sound-01';
export const activities = [
 {
  color:'#286341', iconPath:'M12 21S2 14 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 6-10 13-10 13Z',
  slug:'spot', id:'storming-the-sound', label:'A place you love',
  title:'A place you love',
  description:'Share a place you love and what makes it special.',
  field:'What place came to mind first?', placeholder:'A place in Skagit',
  storyLabel:'Your reflection',
  prompt:'Share a picture of a place you love in Skagit County, or skip this step.'
 },
 {
  color:'#ae4911', iconPath:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Z M12 5v5m0 3v.2',
  slug:'attention', id:'storming-the-sound-attention', label:'Something that needs attention',
  title:'What needs more care?',
  description:'Share a place, group of people or issue that could use support.',
  field:'What place, group of people or issue are you thinking about?', placeholder:'A place, group or issue',
  storyLabel:'Your response',
  prompt:'Share a photo of what needs attention.'
 },
 {
  color:'#16628a', iconPath:'M3 4h18v13H10l-6 4v-4H3z M7 9h10M7 13h6',
  slug:'experience', id:'storming-the-sound-experience', label:'Something that happened today',
  title:'Something that happened today',
  description:'Share a moment, a new connection, or an idea you want to explore.',
  field:'What moment comes to mind?', placeholder:'What stayed with you?',
  storyLabel:'Your response',
  prompt:'Share a photo of the moment if you have one.'
 }
];

// Only the original event can claim older map records without an Event ID.
export const stormingMapEvent = {
 id:eventId, title:'Storming the Sound', activities,
 legacyStoryTypes:activities.map(item=>item.slug)
};

// Original workspaces use deterministic version-5 IDs. Only repeats need a URL parameter.
export function repeatId(value) {
 return typeof value==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)?value.toLowerCase():'';
}

export function activityUrl(item, workspace='') {
 const id=repeatId(workspace);
 return item ? '/?activity='+item.slug+(id?'&story='+id:'') : '/';
}

export function workspaceKey(item, user) {
 return 'storming-the-sound:'+item.slug+':'+user;
}


const submittedStatuses=new Set(['submitted','approved','deployed','changes_requested','rejected']);
/** @returns {Array<{item:typeof activities[number],workspace:string,href:string,submitted:boolean,title:string,status:string}>} */
export function activityHistory(documents,user){
 if(user==null)return [];
 const own=documents.filter(doc=>doc.submitted_by===user && doc.status!=='deleted');
 // Older duplicate copies must never hide a submission behind a draft.
 const copies=new Map();
 for(const doc of own){
  if(doc.doc_type!=='experiment')continue;
  const key=doc.meta?.experiment_id, prior=copies.get(key);
  const rank = d => [Number(submittedStatuses.has(d.status)), d.revision?.saved_at ?? '', d.status, d.revision?.document_id ?? ''].join('|');
  if(!prior || rank(doc)>rank(prior))copies.set(key,doc);
 }
 return own.flatMap(doc=>{
  if(doc.doc_type!=='enter_workspace' || !doc.details)return [];
  let tree;
  try{tree=JSON.parse(doc.details);}catch{return [];}
  if(!Array.isArray(tree?.commits))return [];
  const workspace=doc.revision.document_id;
  return tree.commits.flatMap(commit=>{
   const item=activities.find(a=>a.id===commit?.id);
   if(!item)return [];
   const copy=copies.get('raft-story-enter-'+workspace+'-'+item.id);
   const submitted=submittedStatuses.has(copy?.status);
   return [{item,workspace,href:activityUrl(item,workspace),submitted,
    title:commit.storyTitle?.trim() || item.label,status:submitted?copy.status:'draft'}];
  });
 });
}

// Older publications only have the compound key. Never present inferred
// attribution as a server-recorded link.
export function eventReport(documents) {
 const counts=new Map();
 const rows=[];
 for(const doc of documents){
  if(doc.doc_type!=='experiment' || !submittedStatuses.has(doc.status))continue;
  const meta=doc.meta??{}, key=meta.experiment_id;
  if(typeof key!=='string' || !key.startsWith('raft-story-enter-'))continue;
  const item=activities.find(a=>key.endsWith('-'+a.id));
  if(!item)continue;
  const workspace=key.slice('raft-story-enter-'.length,-item.id.length-1);
  const recorded=meta.event_id===eventId && meta.work_set_id===item.id && meta.source_workspace_id===workspace;
  const legacy=!meta.event_id && !meta.work_set_id && !meta.source_workspace_id;
  counts.set(key,(counts.get(key)??0)+1);
  rows.push({key,document:doc.revision?.document_id,event:meta.event_id??eventId,work:item.id,workspace,user:doc.submitted_by,
   username:doc.submitter_username?.trim() || 'Username unavailable',
   author:doc.author?.trim() || 'No byline',markdown:meta.story_markdown || doc.body_md || '',
   title:doc.title,status:doc.status,date:doc.submitted_at?.slice(0,10)??'—',
   source:recorded?'Recorded':legacy?'Inferred':'Check links'});
 }
 return rows.map(row=>({...row,duplicate:counts.get(row.key)>1}));
}
