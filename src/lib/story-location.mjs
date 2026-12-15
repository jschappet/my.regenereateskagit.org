/** @typedef {'area'|'nearby'|'exact'} StoryPrecision */

/**
 * @param {import('./enter-location.mjs').EnterLocation} location
 * @param {StoryPrecision} precision
 */
export function storyLocationRequest(location,precision){
 if(typeof location==='string'||location.kind==='map')return null;
 const city=location.city.trim(),state=location.state.trim();
 if(!city||!state)return null;
 if(location.kind==='address'){
  const address=location.address.trim();
  return address?{kind:location.kind,address,city,state,precision}:null;
 }
 const street=location.street.trim(),crossStreet=location.crossStreet.trim();
 if(!street||!crossStreet||street.toLowerCase()===crossStreet.toLowerCase())return null;
 return {kind:location.kind,street,crossStreet,city,state,precision};
}
