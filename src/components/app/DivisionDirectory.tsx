import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { divisions } from "./divisions";

export function DivisionDirectory() {
  const [expanded, show] = useState(false);
  return (
    <section aria-label="Divisions" className="mb-6 rounded-2xl bg-[#181940] p-4 text-white sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Workspace</h2>
        <button
          type="button"
          className="min-h-11 rounded-lg px-3 text-sm font-medium text-cyan-200 hover:bg-white/10"
          aria-expanded={expanded}
          aria-controls="division-links"
          onClick={() => show(!expanded)}
        >
          {expanded ? "Show fewer" : "All divisions"}
        </button>
      </div>
      <div id="division-links" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {divisions.slice(0, expanded ? undefined : 12).map(([title, subtitle, to]) => (
          <Link
            key={to}
            to={to}
            className="group flex min-w-0 items-start justify-between gap-2 rounded-xl border border-white/15 bg-white/5 p-4 hover:bg-white/10 focus-visible:outline-cyan-200"
          >
            <div>
              <div className="font-semibold">{title}</div>
              <p className="mt-1 text-sm text-indigo-100">{subtitle}</p>
            </div>
            <ArrowUpRight aria-hidden className="size-4 shrink-0 text-cyan-200" />
          </Link>
        ))}
      </div>
    </section>
  );
}
