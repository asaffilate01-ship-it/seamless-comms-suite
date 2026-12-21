import { createServerFn } from "@tanstack/react-start";
import { publicSides } from "./menu";

// Fixed public endpoint. No cookies, customer details or kitchen credentials.
export const loadLutonSides = createServerFn({ method: "GET" }).handler(
  async () => {
    try {
      const r = await fetch("https://mealdeck.co.uk/api/public/menu", {
        signal: AbortSignal.timeout(6500),
        cache: "no-store",
        redirect: "error",
        credentials: "omit",
      });
      return r.ok ? publicSides(await r.json()) : null;
    } catch {
      return null;
    }
  },
);
