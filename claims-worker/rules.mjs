export const BORDER_MIN = -2500;
export const BORDER_MAX = 2500;
export const MIN = Math.ceil(BORDER_MIN / 16);
export const MAX = Math.floor(BORDER_MAX / 16) - 1;
export const LIMIT = 15;

export function rectangle(input) {
  if (!input || typeof input !== 'object') return null;
  const {x1,z1,x2,z2}=input;
  if (![x1,z1,x2,z2].every(value=>Number.isSafeInteger(value) && value>=MIN && value<=MAX)) return null;
  const claim={x1:Math.min(x1,x2),z1:Math.min(z1,z2),x2:Math.max(x1,x2),z2:Math.max(z1,z2)};
  return claim.x2-claim.x1+1<=LIMIT && claim.z2-claim.z1+1<=LIMIT ? claim : null;
}

export function overlaps(a,b) {
  return a.x1<=b.x2 && b.x1<=a.x2 && a.z1<=b.z2 && b.z1<=a.z2;
}

export function playerName(value) {
  if (typeof value !== 'string') return null;
  const name=value.trim();
  return /^[a-zA-Z0-9_]{3,16}$/.test(name)?name:null;
}
