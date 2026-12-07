import Image from "next/image";
import type { CSSProperties } from "react";

/*
 * The team jersey fills with colour from the hem up as the Team kit group
 * gets paid: a faded grey copy sits underneath, and the full-colour copy is
 * clipped to the funded share. The dashed line marks the current level.
 *
 * The jersey covers roughly 4%–95% of the image's height, so the fill is
 * mapped onto that band: 0% sits at the hem, 100% reaches the collar.
 */
const COLLAR = 4;
const HEM = 95;

export function KitJersey({ pct, caption }: { pct: number; caption: string }) {
  const p = Math.max(0, Math.min(100, pct));
  const top = HEM - (p / 100) * (HEM - COLLAR); // % from the top of the image
  const vars = { "--jersey-top": `${top}%`, "--jersey-hem": `${HEM}%` } as CSSProperties;

  return (
    <figure
      className="jersey relative aspect-square w-full overflow-hidden rounded-xl bg-[#2b2b2b]"
      style={vars}
      role="img"
      aria-label={caption}
    >
      <Image
        src="/team-kit.webp"
        alt=""
        fill
        sizes="(min-width: 768px) 240px, 90vw"
        className="jersey-ghost object-contain"
      />
      <Image
        src="/team-kit.webp"
        alt=""
        fill
        sizes="(min-width: 768px) 240px, 90vw"
        className="jersey-fill object-contain"
      />
      {p > 0 && p < 100 && (
        <div className="jersey-level absolute inset-x-[12%] flex items-center" aria-hidden="true">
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
