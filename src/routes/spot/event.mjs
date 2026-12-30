// TODO(STS-refactor): Replace the fixed activity and slug with versioned shared Work Sets.
// See STORMING-THE-SOUND.md. No participant data belongs in the invitation.
import {mapLocation} from '../../lib/enter-location.mjs';
import {answerSource} from '../../lib/story-title.mjs';

import {activities,eventId} from '../../lib/storming-activities.mjs';
export const shortLink = 'https://my.regenerateskagit.org/';

/** @returns {import('../enter/workspaces').WorkspaceTree & {commits: import('../enter/workspaces').WorkCommit[]}} */
export function eventTree(title, story, point, now, item = activities[0], tags = [], images = []) {
 const {title:activity,id:workId}=item;
 const name = title.trim();
 return {
  version:1, workSetStatuses:true, trashedIds:[],
  entries:[{id:1,parentId:null,interest:activity,status:'Completed',tags:[],notes:'',location:''}],
  commits:[{
   id:workId,eventId,startingEnterId:1,name:activity,status:'Completed',savedAt:now,
   timing:{startDate:'',endDate:'',estimatedMinutes:null},
   results:[{entryId:1,status:'done',notes:'',actualMinutes:null,completedOn:now.slice(0,10),beforePhoto:'',afterPhoto:''}],
   storyTitle:name, storyMarkdown:answerSource(-1,story,images), storyGuide:null,
   storyLocation:point ? mapLocation(point.latitude,point.longitude,'area') : '',
   storyPrecision:'area',storyTags:[...new Set(['skagit-story',...tags])]
  }]
 };
}

export function publicStory(commit, key) {
 const point = commit.storyLocation;
 if (!commit.storyTitle.trim() || !commit.storyMarkdown.trim() || point?.kind !== 'map')
  throw new Error('Enter a place name, a story and a map location.');
 const area = mapLocation(point.latitude,point.longitude,'area');
 if (!area) throw new Error('Choose a valid location.');
 return {
  doc_type:'experiment',title:commit.storyTitle,body_md:'',tags:JSON.stringify(commit.storyTags ?? ['skagit-story']),
  meta:{journey_version:1,experiment_id:key,experiment_status:'completed',
   story_markdown:commit.storyMarkdown,location:commit.storyTitle,location_precision:'area',
   latitude:area.latitude,longitude:area.longitude}
 };
}
