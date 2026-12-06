// Internal URLs, under the base path: url('system-zero/') -> /field-notes/system-zero/.
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

export const url = (p = '') => BASE + p.replace(/^\//, '');
