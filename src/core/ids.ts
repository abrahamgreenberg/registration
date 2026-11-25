// src/core must not depend on DOM or Node types, so declare only what we use.
declare const crypto: { randomUUID(): string };

export function newId(): string {
  return crypto.randomUUID();
}
