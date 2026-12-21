// The one switch between the two ways of hosting a room.
//   'peer'        the room creator's browser referees (works on GitHub Pages)
//   'cloudflare'  a Cloudflare Durable Object referees (needs worker/ deployed)
export const BACKEND = 'peer';

// Only for 'cloudflare'. Leave empty when the Worker also serves this page.
// To keep the page on GitHub Pages, put the Worker address here,
// for example 'https://tercet.your-name.workers.dev'.
export const WORKER_URL = '';

// Only for 'peer'. Options passed to PeerJS. Add your own TURN server under
// config.iceServers if friends on strict networks cannot connect.
export const PEER_OPTIONS = {};
