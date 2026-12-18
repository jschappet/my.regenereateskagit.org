import {locationLabel} from './enter-location.mjs';
import {linksTo} from './journey.mjs';
import {isMapCopy,mapKey} from './raft-flow.mjs';

function validPoint(location){
 const {latitude,longitude}=location??{};
 return Number.isFinite(latitude)&&Math.abs(latitude)<=90
  &&Number.isFinite(longitude)&&Math.abs(longitude)<=180;
}

function locationDocuments(experiment,documents){
 const id=experiment.revision.document_id;
 return [experiment,...documents.filter(doc=>
  ['exploration','action','story'].includes(doc.doc_type)&&linksTo(doc,id))];
}

export function unmappedExperimentLocations(experiments,documents){
 return experiments.flatMap(experiment=>locationDocuments(experiment,documents).flatMap(document=>
  Array.isArray(document.meta?.workspace_locations)
   ? document.meta.workspace_locations.flatMap((location,index)=>location?.address&&!validPoint(location)
      ? [{experiment,document,location,index}] : [])
   : []));
}

export function experimentMapPlaces(experiments,documents,stories=[]){
 const places=new Map();
 const publications=new Map(documents.filter(isMapCopy).map(doc=>[doc.meta.experiment_id,doc]));
 for(const experiment of experiments){
  const id=experiment.revision.document_id;
  const locations=locationDocuments(experiment,documents).flatMap(doc=>[
   ...(Array.isArray(doc.meta?.workspace_locations)?doc.meta.workspace_locations:[]),
   doc.meta?.feed_location,
  ]).filter(validPoint);
  const published=publications.get(mapKey(id))?.meta;
  if(!locations.length&&validPoint(published))locations.push({...published,name:published.location});
  for(const location of locations){
   const {latitude,longitude}=location;
   const key=longitude+','+latitude;
   if(!places.has(key))places.set(key,{key,coordinates:[longitude,latitude],experiments:[]});
   const place=places.get(key);
   if(!place.experiments.some(experiment=>experiment.id===id)){
    place.experiments.push({id,title:experiment.title,location:location.name??''});
   }
  }
 }
 for(const {entry,point} of stories){
  if(!validPoint(point))continue;
  const {latitude,longitude}=point;
  const key=longitude+','+latitude;
  if(!places.has(key))places.set(key,{key,coordinates:[longitude,latitude],experiments:[]});
  places.get(key).experiments.push(entry);
 }
 return [...places.values()];
}

export function communityMapPlaces(records, ownStories=[]){
 const draftsByKey=new Map(ownStories.map(story=>[story.publicationKey,story.entry]));
 const places=new Map();
 for(const record of records.filter(validPoint)){
  const {id,title,latitude,longitude,viewer_id,location_precision,is_mine,story_key}=record;
  const mine=is_mine===true;
  const coordinateKey=longitude+','+latitude;
  const approximate=location_precision==='area';
  const key=(mine?'mine:':'community:')+coordinateKey+(approximate?':area':'');
  if(!places.has(key))places.set(key,{key,coordinateKey,community:!mine,approximate,coordinates:[longitude,latitude],experiments:[]});
  const place=places.get(key);
  if(!place.experiments.some(experiment=>experiment.id===id)){
   place.experiments.push({id,title,location:'',href:(story_key&&draftsByKey.get(story_key)?.href) || (viewer_id
    ? '/view/?id='+encodeURIComponent(viewer_id)
    : 'https://regenerateskagit.org/experiments/map/')});
  }
 }
 return [...places.values()];
}

export function draftStoryLocations(documents,ownerId){
 if(ownerId == null)return [];
 return documents.flatMap(document=>{
  if(document.doc_type!=='enter_workspace'||document.submitted_by!==ownerId||!document.details)return [];
  let tree;
  try{tree=JSON.parse(document.details);}catch{return [];}
  if(tree?.version!==1||!Array.isArray(tree.entries)||!Array.isArray(tree.commits))return [];
  const entries=new Map(tree.entries.map(entry=>[entry.id,entry]));
  const workspace=document.revision.document_id;
  return tree.commits.flatMap(commit=>{
   if(!commit?.id||!(commit.storyMarkdown?.trim()||commit.storyLocation!==undefined||commit.storyTags!==undefined))return [];
   const start=entries.get(commit.startingEnterId);
   const location=commit.storyLocation??start?.location;
   if(!location||(typeof location==='string'&&!location.trim()))return [];
   const title=commit.storyMarkdown?.match(/^#\s+(.+)$/m)?.[1]?.trim()||commit.name?.trim()||start?.interest?.trim()||document.title;
   const href='/enter/story/?'+new URLSearchParams({workspace,commit:commit.id});
   const point=location.kind==='map'?location:location.mapPoint;
   return [{
    point,
    publicationKey:mapKey('enter-'+workspace+'-'+commit.id),
    entry:{id:'draft:'+workspace+':'+commit.id,title,location:locationLabel(location),href,storyDraft:true}
   }];
  });
 });
}

export {validPoint};
