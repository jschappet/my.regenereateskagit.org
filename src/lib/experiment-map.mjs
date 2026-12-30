import {markdownImages} from './markdown.mjs';
import {activities,activityUrl} from './storming-activities.mjs';
import {hasStoryDraft,storyFields} from './story-title.mjs';
import {locationLabel} from './enter-location.mjs';
import {mapKey} from './raft-flow.mjs';

function validPoint(location){
 const {latitude,longitude}=location??{};
 return Number.isFinite(latitude)&&Math.abs(latitude)<=90
  &&Number.isFinite(longitude)&&Math.abs(longitude)<=180;
}

export function draftStoryPlaces(stories){
 const places=new Map();
 for(const {entry,point} of stories){
  if(!validPoint(point))continue;
  const {latitude,longitude}=point;
  const activity=entry.activity;
  const key=longitude+','+latitude+(activity?':'+activity.slug:'');
  if(!places.has(key))places.set(key,{key,activity,coordinates:[longitude,latitude],stories:[]});
  places.get(key).stories.push(entry);
 }
 return [...places.values()];
}

// Match before grouping pins so counts, previews and links use the same stories.
export function mapEventStories(records, event){
 if(!event)return records;
 return records.filter(record=>record.event_id!=null
  ? record.event_id===event.id
  : event.legacyStoryTypes?.includes(record.story_type)===true);
}

export function communityMapPlaces(records, ownStories=[], event=null){
 const draftsByKey=new Map(ownStories.map(story=>[story.publicationKey,story.entry]));
 const places=new Map();
 for(const record of mapEventStories(records,event).filter(validPoint)){
  const {id,title,latitude,longitude,location_precision,is_mine,story_key}=record;
  const mine=is_mine===true;
  const coordinateKey=longitude+','+latitude;
  const approximate=location_precision==='area';
  const activity=(event ? event.activities??[] : activities).find(item=>item.slug===record.story_type) ?? draftsByKey.get(story_key)?.activity;
  const key=(mine?'mine:':'community:')+coordinateKey+(approximate?':area':'')+(activity?':'+activity.slug:'');
  if(!places.has(key))places.set(key,{key,coordinateKey,activity,community:!mine,approximate,coordinates:[longitude,latitude],stories:[]});
  const place=places.get(key);
  if(!place.stories.some(story=>story.id===id)){
   const readUrl='/?map&read='+encodeURIComponent(id);
   const href=(story_key && draftsByKey.get(story_key)?.href) || readUrl;
   place.stories.push({id,title,image:record.image_url || null,location:'',href});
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
   if(!commit?.id||!hasStoryDraft(commit))return [];
   const start=entries.get(commit.startingEnterId);
   const location=commit.storyLocation??start?.location;
   if(!location||(typeof location==='string'&&!location.trim()))return [];
   const title=storyFields(commit).title.trim()||commit.name?.trim()||start?.interest?.trim()||document.title;
   const activity=activities.find(item=>item.id===commit.id);
   const href=activity ? activityUrl(activity,workspace) : '/enter/story/?'+new URLSearchParams({workspace,commit:commit.id});
   const point=location.kind==='map'?location:location.mapPoint;
   return [{
    point,
    publicationKey:mapKey('enter-'+workspace+'-'+commit.id),
    entry:{activity,id:'draft:'+workspace+':'+commit.id,title,image:markdownImages(commit.storyMarkdown??'')[0]?.url??null,location:locationLabel(location),href,storyDraft:true}
   }];
  });
 });
}

export {validPoint};
