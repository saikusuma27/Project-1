import nodeCrypto from "crypto";

if (typeof (globalThis as any).crypto === "undefined" || typeof (globalThis as any).crypto.hash !== "function") {
  (globalThis as any).crypto = (globalThis as any).crypto || {};
  (globalThis as any).crypto.hash = (alg: string, text: string, encoding: string) => {
    return nodeCrypto.createHash(alg).update(text).digest(encoding);
  };
}
