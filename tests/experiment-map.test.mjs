import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geoContains,geoMercator,geoPath} from 'd3';
import {draftStoryLocations,draftStoryPlaces} from '../src/lib/experiment-map.mjs';

const point={latitude:48.42,longitude:-122.33,name:'Garden'};
const draft=(id,doc_type,meta={})=>({revision:{document_id:id},doc_type,title:id,meta});

test('experiment locations and map copies do not create story draft pins',()=>{
 const documents=[
  draft('first','experiment',{workspace_locations:[point,{address:'Garden'}]}),
  draft('copy','experiment',{journey_version:1,experiment_id:'raft-story-first',...point}),
  draft('action','action',{feed_location:point}),
 ].map(document=>({...document,submitted_by:7}));
 assert.deepEqual(draftStoryLocations(documents,7),[]);
});

test('the bundled geography fits the watershed at desktop and mobile sizes',()=>{
 const data=JSON.parse(readFileSync(new URL('../static/map/skagit-geography.json',import.meta.url)));
 const extent={type:'FeatureCollection',features:[...data.basins.features,...data.watersheds.features]};
 const basins=new Map(data.watersheds.features.map(basin=>[basin.properties.name,basin]));
 const canada=[-121.08,49.06],stanwood=[-122.35,48.24],southForkDelta=[-122.38,48.26];
 assert.ok(geoContains(basins.get('Upper Skagit'),canada));
 assert.ok(geoContains(basins.get('Lower Skagit'),southForkDelta));
 assert.ok(!basins.has('Stillaguamish'));
 assert.ok(!geoContains(extent,stanwood));
 assert.ok(!geoContains(basins.get('Lower Skagit'),stanwood));
 for(const [width,height] of [[900,480],[340,290]]){
  const projection=geoMercator().fitExtent([[24,24],[width-24,height-24]],extent);
  const path=geoPath(projection);
  const [[left,top],[right,bottom]]=path.bounds(extent);
  assert.ok(left>=23&&top>=23&&right<=width-23&&bottom<=height-23);
  const [x,y]=projection([-122.33,48.42]);
  assert.ok(x>24&&x<width-24&&y>24&&y<height-24);
  assert.ok(path(data.rivers)?.startsWith('M'));
 }
});

test('community locations stay separate from personal pins even at the same coordinates',async()=>{
 const {communityMapPlaces}=await import('../src/lib/experiment-map.mjs');
 const [place]=communityMapPlaces([
  {id:'story',title:'Community story',viewer_id:'experiment',...point},
  {id:'other',title:'Published story',...point},
  {id:'invalid',title:'Missing coordinates',latitude:null,longitude:null},
 ]);
 assert.equal(place.key,'community:-122.33,48.42');
 assert.equal(place.coordinateKey,'-122.33,48.42');
 assert.equal(place.community,true);
 assert.equal(place.stories.length,2);
 assert.deepEqual(place.stories.map(s=>s.href),['/?map&read=story','/?map&read=other']);
});

test('located Enter stories appear with private draft links and address-only stories remain discoverable',()=>{
 const {latitude,longitude}=point;
 const location={kind:'map',precision:'area',latitude,longitude};
 const address={kind:'address',precision:'city',address:'',city:'Mount Vernon',state:'WA'};
 const tree={version:1,entries:[{id:1,interest:'Planting the garden',location}],commits:[
  {id:'written',startingEnterId:1,storyMarkdown:'# A garden story'},
  {id:'address',startingEnterId:1,storyLocation:address},
  {id:'placed',startingEnterId:1,storyTitle:'First sprouts',storyLocation:{...address,mapPoint:location}},
  {id:'removed',startingEnterId:1,storyMarkdown:'Text',storyLocation:''},
  {id:'unstarted',startingEnterId:1}
 ]};
 const workspace={...draft('a','enter_workspace'),submitted_by:7,details:JSON.stringify(tree)};
 const stories=draftStoryLocations([workspace,{...workspace,submitted_by:8}],7);
 assert.equal(stories.length,3);
 assert.equal(stories[1].point,undefined);
 assert.equal(stories[1].entry.location,'Mount Vernon, WA');
 const experiment={...draft('experiment','experiment'),meta:{workspace_locations:[point]}};
 const [place]=draftStoryPlaces(draftStoryLocations([experiment,workspace],7));
 assert.deepEqual(place.stories.map(entry=>entry.title),['A garden story','First sprouts']);
 assert.equal(place.stories[0].href,'/enter/story/?workspace=a&commit=written');
 assert.deepEqual(draftStoryLocations([workspace],undefined),[]);
});

test('reviewed stories at one location are separated by ownership and own stories retain their draft link',async()=>{
 const {communityMapPlaces}=await import('../src/lib/experiment-map.mjs');
 const publicationKey='raft-story-enter-workspace-workset';
 const ownStory={publicationKey,entry:{href:'/enter/story/?workspace=workspace&commit=workset'}};
 const [mine,others]=communityMapPlaces([
  {id:'mine',title:'My story',is_mine:true,story_key:publicationKey,...point},
  {id:'others',title:'Community story',is_mine:false,...point}
 ],[ownStory]);
 assert.equal(mine.community,false);
 assert.equal(mine.stories[0].href,ownStory.entry.href);
 assert.equal(others.community,true);
 assert.notEqual(mine.key,others.key);
});

test('pin previews use the submitted cover, never a newer draft or unselected upload',async()=>{
 const {communityMapPlaces}=await import('../src/lib/experiment-map.mjs');
 const tree={version:1,entries:[{id:1}],commits:[{id:'a',startingEnterId:1,storyTitle:'Trail',
  storyLocation:{kind:'map',...point},storyUploads:[{url:'/unselected.jpg'}],
  storyMarkdown:'Walk\n\n![Trail](</draft.jpg>)'}]};
 const [story]=draftStoryLocations([{...draft('a','enter_workspace'),submitted_by:7,details:JSON.stringify(tree)}],7);
 assert.equal(story.entry.image,'/draft.jpg');
 const [place]=communityMapPlaces([
  {id:'1',title:'Trail',is_mine:true,story_key:story.publicationKey,image_url:'/approved.jpg',...point},
  {id:'2',title:'River',is_mine:true,story_key:story.publicationKey,...point}
 ],[story]);
 assert.deepEqual(place.stories.map(s=>s.image),['/approved.jpg',null]);
});

test('three story types at the same location keep distinct icons, colors and counts',async()=>{
 const {activities}=await import('../src/lib/storming-activities.mjs');
 const {communityMapPlaces}=await import('../src/lib/experiment-map.mjs');
 const rows=activities.map(item=>({...point,id:item.id,title:item.title,story_type:item.slug,location_precision:'area'}));
 const pins=communityMapPlaces([...rows,{...rows[0],id:'another'}]);
 assert.deepEqual(pins.map(pin=>pin.stories.length),[2,1,1]);
 assert.equal(new Set(pins.map(pin=>pin.activity.iconPath)).size,3);
 assert.equal(new Set(pins.map(pin=>pin.activity.color)).size,3);
 const tree={version:1,entries:[],commits:activities.map(item=>({id:item.id,storyTitle:item.title,storyLocation:{kind:'map',...point}}))};
 const drafts=draftStoryLocations([{...draft('a','enter_workspace'),submitted_by:7,details:JSON.stringify(tree)}],7);
 assert.deepEqual(draftStoryPlaces(drafts).map(pin=>pin.activity.slug),['spot','attention','experience']);
});

import {communityMapPlaces,mapEventStories} from '../src/lib/experiment-map.mjs';
import {stormingMapEvent} from '../src/lib/storming-activities.mjs';

test('the presentation map filters before grouping, including legacy activity pins',()=>{
 const legacy=stormingMapEvent.activities.map(item=>({...point,id:item.slug,story_type:item.slug}));
 const records=[...legacy,
  {...point,id:'new',event_id:stormingMapEvent.id,story_type:'spot'},
  {...point,id:'unrelated',story_type:null},
  {...point,id:'different-event',event_id:'next',story_type:'spot',is_mine:true},
 ];
 const places=communityMapPlaces(records,[],stormingMapEvent);
 assert.equal(places.length,3);
 assert.deepEqual(places.flatMap(p=>p.stories.map(s=>s.id)).sort(),['attention','experience','new','spot']);
 assert.equal(communityMapPlaces(records).flatMap(p=>p.stories).length,records.length);
});

test('future events use their own IDs even when prompts overlap or have no icon',()=>{
 const event={id:'next',title:'Next event'};
 const records=[{...point,id:'legacy',story_type:'spot',event_id:null},
  {...point,id:'shared',event_id:'next',story_type:'spot'},
  {...point,id:'new-type',event_id:'next'},
  {...point,id:'unrelated',event_id:'another'}];
 assert.deepEqual(mapEventStories(records,event).map(r=>r.id),['shared','new-type']);
 assert.equal(communityMapPlaces(records,[],event)[0].stories.length,2);
 assert.deepEqual(mapEventStories(records,{id:'unknown'}),[]);
});
