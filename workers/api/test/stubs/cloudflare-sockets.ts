// Node stand-in for the Workers-only "cloudflare:sockets" module. Real TCP is never used in tests.
export function connect(): never {
  throw new Error("cloudflare:sockets is not available in tests");
}
