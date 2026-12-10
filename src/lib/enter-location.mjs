/**
 * @typedef {{kind:'address', precision:'city'|'street', address:string, city:string, state:string, mapPoint?:MapLocation}} AddressLocation
 * @typedef {{kind:'map', precision:'area'|'pin', latitude:number, longitude:number}} MapLocation
 * @typedef {{kind:'intersection', street:string, crossStreet:string, city:string, state:string, mapPoint?:MapLocation}} IntersectionLocation
 * @typedef {string|AddressLocation|IntersectionLocation|MapLocation} EnterLocation
 */

/** @returns {AddressLocation | null} */
export function addressLocation({address, city, state}, precision) {
 if (!city.trim() || !state.trim() || (precision === 'street' && !address.trim())) return null;
 return {kind:'address', precision, address, city, state};
}

/** @returns {IntersectionLocation | null} */
export function intersectionLocation({street, crossStreet, city, state}) {
 if (![street, crossStreet, city, state].every(part => part.trim()) ||
     street.trim().toLowerCase() === crossStreet.trim().toLowerCase()) return null;
 return {kind:'intersection', street, crossStreet, city, state};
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
 if (location.kind === 'intersection') return [location.street.trim() + ' & ' + location.crossStreet.trim(),
  location.city.trim(), location.state.trim()].filter(Boolean).join(', ');
 const digits = location.precision === 'area' ? 2 : 5;
 const point = [location.latitude, location.longitude].map(coordinate => coordinate.toFixed(digits)).join(', ');
 return (location.precision === 'area' ? 'Approximate area' : 'Map pin') + ' · ' + point;
}
