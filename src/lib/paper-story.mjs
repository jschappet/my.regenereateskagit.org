// Keep the alphabet and check character in sync with tooling/story-sheets.py.
// A printed ID identifies paper. It never grants access to a member's uploads.
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function sheetId(value) {
 const raw = (value ?? '').toUpperCase().replace(/[\s-]/g,'');
 if (raw.length !== 10 || [...raw].some(c => !alphabet.includes(c))) return '';
 const check = [...raw.slice(0,9)].reduce((sum,c,i) => sum+(2*i+1)*alphabet.indexOf(c),0);
 return alphabet[check % alphabet.length] === raw[9] ? raw.slice(0,5)+'-'+raw.slice(5) : '';
}

export function sheetKey(id,user) {
 if (!sheetId(id) || !user) throw new Error('A valid sheet and signed-in account are required.');
 return 'storming-the-sound:paper:'+sheetId(id)+':'+user;
}
