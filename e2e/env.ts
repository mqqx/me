/** What the e2e server (serve.ts) and the tests agree on. */
export const PORT = 4193;
export const APP_PORT = 4194;
export const JWKS_PORT = 4195;
export const SOURCES_PORT = 4196;
export const AUDIENCE = 'me-e2e';
export const USER = 'tom@example.com';
export const STRANGER = 'tina@example.com';
/** Written by serve.ts on every start; gitignored. Not test-results/: Playwright empties that */
export const TOKEN_FILE = new URL('.access-token', import.meta.url).pathname;
export const STRANGER_TOKEN_FILE = new URL('.stranger-token', import.meta.url).pathname;
