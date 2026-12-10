import assert from 'node:assert/strict';
import test from 'node:test';
import {addressLocation,intersectionLocation,locationLabel,mapLocation} from '../src/lib/enter-location.mjs';

test('address fields are saved as entered with either publishing precision',()=>{
 const input={address:' 123 Main Street ',city:' Mount Vernon ',state:' WA '};
 const city=addressLocation(input,'city');
 assert.deepEqual(city,{kind:'address',precision:'city',...input});
 assert.deepEqual(addressLocation(input,'street'),{kind:'address',precision:'street',...input});
 assert.equal(locationLabel(city),'123 Main Street, Mount Vernon, WA');
 assert.equal(locationLabel(addressLocation({...input,address:''},'city')),'Mount Vernon, WA');
 assert.equal(addressLocation({...input,address:'  '},'street'),null);
 assert.equal(locationLabel('Existing location note'),'Existing location note');
});

test('area precision stores only the rounded pin and rejects incomplete or invalid points',()=>{
 assert.deepEqual(mapLocation(48.421234,-122.330123,'area'),
  {kind:'map',precision:'area',latitude:48.42,longitude:-122.33});
 assert.deepEqual(mapLocation(48.421234,-122.330123,'pin'),
  {kind:'map',precision:'pin',latitude:48.42123,longitude:-122.33012});
 assert.equal(mapLocation(48.42,undefined,'area'),null);
 assert.equal(mapLocation(91,0,'pin'),null);
 assert.equal(mapLocation(0,-181,'pin'),null);
 assert.ok(mapLocation(0,0,'pin'));
});

test('cross streets are stored separately and shown together in the location label',()=>{
 const input={street:' First Street ',crossStreet:'Baker Avenue',city:'Mount Vernon',state:'WA'};
 const intersection=intersectionLocation(input);
 assert.deepEqual(intersection,{kind:'intersection',...input});
 assert.equal(locationLabel(intersection),'First Street & Baker Avenue, Mount Vernon, WA');
 assert.equal(intersectionLocation({...input,crossStreet:'first street'}),null);
 assert.equal(intersectionLocation({...input,crossStreet:''}),null);
});
