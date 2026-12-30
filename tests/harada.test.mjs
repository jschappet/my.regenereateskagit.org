import assert from 'node:assert/strict';
import test from 'node:test';
import {haradaChildren, haradaProgress, haradaRoot, haradaSlots, haradaWorkEntries} from '../src/routes/enter/harada.ts';

const entry=(id,parentId,status='Active')=>({id,parentId,status,interest:'Entry '+id,notes:'keep',photos:[{url:'sample',description:'keep'}]});
test('partial and full charts place existing children around the center in order without mutation',()=>{
 const children=Array.from({length:10},(_,i)=>entry(i+2,1));
 const snapshot=structuredClone(children);
 const slots=haradaSlots(children);
 assert.equal(slots.length,9);
 assert.equal(slots[4],null);
 assert.deepEqual(slots.filter(Boolean).map(e=>e.id),[2,3,4,5,6,7,8,9]);
 assert.equal(slots[0],children[0]);
 assert.deepEqual(children,snapshot);
 assert.deepEqual(haradaSlots(children.slice(0,1)).filter(Boolean),[children[0]]);
 assert.equal(haradaSlots([]).filter(Boolean).length,0);
});
test('committed chart preserves selected descendant hierarchy without drawing unselected siblings',()=>{
 const entries=[entry(1,null),entry(2,1),entry(3,2,'Completed'),entry(4,3),entry(5,1),entry(6,null),entry(7,6)];
 const selected=new Set([3,4,7]);
 const chart=haradaWorkEntries(entries,1,selected);
 assert.deepEqual(chart.map(e=>e.id),[1,2,3,4]);
 assert.equal(chart[2],entries[2]);
 assert.deepEqual(haradaProgress(chart,1,selected),{total:2,completed:1});
 assert.equal(haradaRoot(entries,4),1);
 assert.equal(haradaRoot(entries,7),6);
 assert.deepEqual(haradaChildren(entries,1).map(e=>e.id),[2,5]);
});
test('deep and overflow work remains reachable and fresh status appears in progress',()=>{
 const entries=[entry(1,null),...Array.from({length:9},(_,i)=>entry(i+2,1)),entry(11,10)];
 assert.equal(haradaChildren(entries,1).length,9);
 assert.equal(haradaRoot(entries,11),1);
 assert.deepEqual(haradaProgress(entries,1),{total:10,completed:0});
 const changed=entries.map(e=>e.id===11?{...e,status:'Completed'}:e);
 assert.deepEqual(haradaProgress(changed,1),{total:10,completed:1});
 assert.equal(changed[10].notes,'keep');
});
