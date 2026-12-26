/** An id we are willing to echo back and write to logs: no spaces, quotes or line breaks, and a sane length. */
const SANE_ID = /^[A-Za-z0-9._-]{8,128}$/;

export function requestIdFrom(incoming: string | null | undefined): string {
  return incoming && SANE_ID.test(incoming) ? incoming : crypto.randomUUID();
}
