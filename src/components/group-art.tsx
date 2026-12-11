import Image from "next/image";
import type { CSSProperties } from "react";
import type { GroupKey } from "@/lib/groups";

/*
 * Each group's artwork fills from the bottom up as the group gets paid. A dim
 * copy sits underneath and the lit copy is clipped to the funded share; the
 * dashed line marks the current level.
 *
 * - kit:   the team jersey, its own colours rising from hem to collar
 * - entry: the Double Century logo, its own colours rising on navy
 * - stay:  the accommodation photo, filling the whole panel
 * - food:  a one-colour icon, so it fills with the jersey's heat colours
 *          instead (cool at the bottom, sun yellow at the top)
 *
 * top/bottom: where the artwork starts and ends, as % of the panel height,
 * so 0% sits at its lowest edge and 100% reaches its highest.
 */
type Art = { src: string; panel: string; inset: string; top: number; bottom: number; mode: "reveal" | "heat"; fit?: "contain" | "cover" };

const ART: Record<GroupKey, Art> = {
  kit: { src: "/team-kit.webp", panel: "bg-[#2b2b2b]", inset: "inset-0", top: 4, bottom: 95, mode: "reveal" },
  entry: { src: "/group-entry.png", panel: "bg-ink", inset: "inset-[9%]", top: 12, bottom: 88, mode: "reveal" },
  stay: { src: "/group-accommodation.webp", panel: "bg-ink", inset: "inset-0", top: 0, bottom: 100, mode: "reveal", fit: "cover" },
  food: { src: "/group-food.png", panel: "bg-ink", inset: "inset-[12%]", top: 13, bottom: 87, mode: "heat" },
};

export function GroupArt({ kind, pct, caption }: { kind: GroupKey; pct: number; caption: string }) {
  const a = ART[kind];
  const p = Math.max(0, Math.min(100, pct));
  const top = a.bottom - (p / 100) * (a.bottom - a.top); // % from the top of the panel
  const vars = { "--art-top": `${top}%`, "--art-start": `${a.bottom}%` } as CSSProperties;
  const mask = {
    maskImage: `url(${a.src})`,
    maskSize: "contain",
    maskRepeat: "no-repeat",
    maskPosition: "center",
  } satisfies CSSProperties;

  return (
    <figure className={`relative aspect-square w-full overflow-hidden rounded-xl ${a.panel}`} style={vars} role="img" aria-label={caption}>
      {a.mode === "reveal" ? (
        <>
          <div className={`absolute ${a.inset}`}>
            <Image src={a.src} alt="" fill sizes="(min-width: 768px) 240px, 90vw" className={`art-ghost ${a.fit === "cover" ? "object-cover" : "object-contain"}`} />
          </div>
          <div className={`art-fill absolute inset-0`}>
            <div className={`absolute ${a.inset}`}>
              <Image src={a.src} alt="" fill sizes="(min-width: 768px) 240px, 90vw" className={a.fit === "cover" ? "object-cover" : "object-contain"} />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className={`absolute ${a.inset} bg-white/15`} style={mask} />
          <div className="art-fill absolute inset-0">
            <div className={`art-heat-up absolute ${a.inset}`} style={mask} />
          </div>
        </>
      )}
      {p > 0 && p < 100 && (
        <div className="art-level absolute inset-x-[10%] flex items-center" aria-hidden="true">
          <span className="h-0 flex-1 border-t-2 border-dashed border-white/80" />
        </div>
      )}
      <span
        className="absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white tabular-nums"
        aria-hidden="true"
      >
        {p}%
      </span>
    </figure>
  );
}
