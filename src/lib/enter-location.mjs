/**
 * @typedef {{kind:'address', precision:'city'|'street', address:string, city:string, state:string, mapPoint?:MapLocation}} AddressLocation
 * @typedef {{kind:'map', precision:'area'|'pin', latitude:number, longitude:number}} MapLocation
 * @typedef {string|AddressLocation|MapLocation} EnterLocation
 */

/** @returns {AddressLocation | null} */
export function addressLocation({address, city, state}, precision) {
 if (!city.trim() || !state.trim() || (precision === 'street' && !address.trim())) return null;
 return {kind:'address', precision, address, city, state};
}

/** @returns {MapLocation | null} */
export function mapLocation(latitude, longitude, precision) {
 if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
     !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
 const digits = precision === 'area' ? 2 : 5;
 return {kind:'map', precision, latitude:Number(latitude.toFixed(digits)), longitude:Number(longitude.toFixed(digits))};
}

/** @param {EnterLocation} location */
export function locationLabel(location) {
 if (typeof location === 'string') return location.trim();
 if (location.kind === 'address') return [location.address, location.city, location.state].map(part => part.trim()).filter(Boolean).join(', ');
 const digits = location.precision === 'area' ? 2 : 5;
 const point = [location.latitude, location.longitude].map(coordinate => coordinate.toFixed(digits)).join(', ');
 return (location.precision === 'area' ? 'Approximate area' : 'Map pin') + ' · ' + point;
}
