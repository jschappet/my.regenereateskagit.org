export const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', '.heic', '.heif'];
export const photoHint = 'JPG, PNG, WebP, HEIC or HEIF up to 25 MB';
export const photoLimit = 25 * 1024 * 1024;

// Photos can arrive with an empty MIME type or a JPEG payload under a HEIC name.
export async function photoFormat(file) {
 if (!file.size || file.size > photoLimit) throw new Error('Choose a nonempty photo. ' + photoHint + '.');
 const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
 const header = String.fromCharCode(...bytes);
 if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
 if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
 if (header.startsWith('RIFF') && header.slice(8,12) === 'WEBP') return 'webp';
 if (header.slice(4,8) === 'ftyp' && /^(heic|heix|hevc|hevx|mif1|msf1)/.test(header.slice(8))) return 'heic';
 throw new Error('Choose a supported photo. ' + photoHint + '.');
}
