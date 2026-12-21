import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { loadLutonSides } from "./menu.functions";
import type { Slide } from "./rotation";

export const menuCopy = {
  title: "MealDeck Luton · Load’d sides",
  body: "Scan for today’s menu, prices and availability.",
};
export function isMenu(
  item: Pick<Slide, "title" | "body" | "priority" | "media">,
) {
  return (
    !item.priority &&
    !item.media &&
    item.title === menuCopy.title &&
    item.body === menuCopy.body
  );
}
export function Luton({ offline }: { offline: boolean }) {
  const get = useServerFn(loadLutonSides);
  const [connectedSince, setConnectedSince] = useState(() =>
    typeof navigator !== "undefined" && navigator.onLine ? 0 : Infinity,
  );
  useEffect(() => {
    const disconnect = () => setConnectedSince(Infinity);
    const reconnect = () => setConnectedSince(Date.now());
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const feed = useQuery({
    queryKey: ["luton-public-sides"],
    queryFn: () => get(),
    enabled: !offline && Number.isFinite(connectedSince),
    retry: false,
    refetchInterval: 25000,
    staleTime: 0,
    gcTime: 30000,
  });
  const live =
    !offline &&
    feed.dataUpdatedAt >= connectedSince &&
    !feed.error &&
    feed.fetchStatus !== "paused" &&
    feed.data &&
    now - feed.data.at < 60000 &&
    now >= feed.data.at - 6000
      ? feed.data
      : null;
  return (
    <article className="oq-luton">
      <div>
        <header>MealDeck · Luton</header>
        <strong>Load’d sides</strong>
        {live ? (
          live.lines.map(({ name, pence }, index) => (
            <div className="oq-price" key={index}>
              <span>{name}</span>
              <b>£{(pence / 100).toFixed(2)}</b>
            </div>
          ))
        ) : (
          <div>{menuCopy.body}</div>
        )}
      </div>
      <aside>
        <img src="/luton-menu.svg" alt="Open the MealDeck ordering menu" />
        Scan to order
        <br />
        mealdeck.co.uk
      </aside>
    </article>
  );
}
