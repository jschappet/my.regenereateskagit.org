// Keep the original spot key and commit ID so existing stories still open.
export const activities = [
 {
  slug:'spot', id:'storming-the-sound', label:'A favorite spot',
  title:'Tell us about your favorite spot in Skagit',
  description:'Share a place you love and what makes it special.',
  field:'Please name your place in Skagit.', placeholder:'A place in Skagit',
  prompt:'Please share a picture of one of your favorite places. Please describe what makes this space special for you.'
 },
 {
  slug:'attention', id:'storming-the-sound-attention', label:'A spot that needs attention',
  title:'Is there a spot you know of that needs attention?',
  description:'Point out a place that could use some care.',
  field:'Spot that needs attention', placeholder:'Where did you notice it?',
  prompt:'What did you notice? Describe what could help this place.'
 },
 {
  slug:'experience', id:'storming-the-sound-experience', label:'My Storming the Sound experience',
  title:'Tell us about your experience at Storming the Sound',
  description:'Share a new connection, a follow-up or something that excited you.',
  field:'Story title', placeholder:'What stayed with you?',
  prompt:'Tell us about a new connection, something you want to follow up on, or something new you’re excited about.'
 }
];

// Original workspaces use deterministic version-5 IDs. Only repeats need a URL parameter.
export function repeatId(value) {
 return typeof value==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)?value.toLowerCase():'';
}

export function activityUrl(item, workspace='') {
 const id=repeatId(workspace);
 return item ? '/spot/?activity='+item.slug+(id?'&story='+id:'') : '/spot/';
}

export function workspaceKey(item, user) {
 return 'storming-the-sound:'+item.slug+':'+user;
}


const submittedStatuses=new Set(['submitted','approved','deployed','changes_requested','rejected']);
/** @returns {Array<{item:typeof activities[number],workspace:string,href:string,submitted:boolean,title:string,status:string}>} */
export function activityHistory(documents,user){
 if(user==null)return [];
 const own=documents.filter(doc=>doc.submitted_by===user && doc.status!=='deleted');
 const copies=new Map(own.filter(doc=>doc.doc_type==='experiment')
  .map(doc=>[doc.meta?.experiment_id,doc]));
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
