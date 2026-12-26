import {mapLocation} from '../../lib/enter-location.mjs';

const bounds=[-122.8,48.29,-120.65,48.67];
const suffixes={st:'street',ave:'avenue',rd:'road',dr:'drive',ln:'lane',blvd:'boulevard',hwy:'highway',ct:'court',pl:'place',pkwy:'parkway',n:'north',s:'south',e:'east',w:'west'};
function street(value){
 return value.toLowerCase().replace(/\./g,'').split(/\s+/).filter(Boolean)
  .map(word=>suffixes[word]??word).join(' ');
}
function match(lat,lon,label){
 if(!(lon>=bounds[0] && lat>=bounds[1] && lon<=bounds[2] && lat<=bounds[3]))return null;
 const pin=mapLocation(lat,lon,'pin');
 return pin ? {pin,label} : null;
}
async function request(url,signal){
 const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw new Error('Lookup failed');
 return response.json();
}

// Look for actual shared road nodes, never the midpoint of either street.
async function intersections(roads,city,signal){
 const [a,b]=roads.map(street);
 if(!a || !b || a===b || ![a,b,city].every(s=>/^[a-z0-9 '-]*$/i.test(s)))return [];
 const area=city ? 'area["boundary"="administrative"]["name"~"^'+city+'$",i]->.town;' : '';
 const way=name=>'way'+(city?'(area.town)':'')+'["highway"]["name"~"(^| )'+name+'( |$)",i]';
 const query='[out:json][timeout:10][bbox:48.29,-122.8,48.67,-120.65];'+area+
  way(a)+'->.a;'+way(b)+'->.b;node(w.a)(w.b);out 12;';
 const data=await request('https://overpass-api.de/api/interpreter?'+new URLSearchParams({data:query}),signal);
 if(data.remark)throw new Error('Lookup failed');
 return data.elements.map(n=>match(n.lat,n.lon,roads.join(' & ')+(city?', '+city:''))).filter(Boolean);
}

export async function locate(input,signal){
 const [line,locality='']=input.trim().split(/\s*,\s*/);
 const roads=line.split(/\s*(?:&|@|\/)\s*|\s+(?:and|at)\s+/i);
 if(roads.length===2){
  const city=locality.replace(/\b(?:WA|Washington|\d{5})\b/gi,'').trim();
  const results=await intersections(roads,city,signal);
  if(results.length>1 && results.some(r=>Math.abs(r.pin.latitude-results[0].pin.latitude)>.002 ||
   Math.abs(r.pin.longitude-results[0].pin.longitude)>.002))return [];
  return results.slice(0,1);
 }
 const params=new URLSearchParams({q:input,bbox:bounds.join(','),limit:'6',lang:'en'});
 const data=await request('https://photon.komoot.io/api/?'+params,signal);
 const number=line.match(/^\d+\b/)?.[0];
 return data.features.flatMap(({properties:p,geometry:g})=>{
  if(number && String(p.housenumber)!==number)return [];
  if(!p.housenumber && !p.name || ['city','county','state','street','locality'].includes(p.type))return [];
  const label=[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.city].filter(Boolean).join(', ');
  const result=match(g.coordinates[1],g.coordinates[0],label);
  return result?[result]:[];
 });
}
