// A URL on this site. The site may be served from a sub-path (a GitHub Pages project site, say /field-notes/), set by
// BASE_PATH at build time, so every internal link goes through here: url('system-zero/') -> /field-notes/system-zero/.
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

export const url = (p = '') => BASE + p.replace(/^\//, '');
