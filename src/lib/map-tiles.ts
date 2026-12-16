// Map background tiles, loaded by the browser straight from OpenStreetMap's
// tile servers (standard use under their policy: real visitors, with our
// page as Referer, and the attribution shown on the map). They used to go
// through our own /api/tiles proxy, which cost server CPU on every tile --
// the biggest single CPU cost on Vercel -- for no visible difference.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
