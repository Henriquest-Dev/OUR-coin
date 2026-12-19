/*
 * Drawings of the bank icons, loaded once and only when a bank icon is on screen (the short list
 * of common icons is in the main bundle). Kept by the service worker, so they work offline too.
 */
import { useEffect, useState } from "react";

type Paths = Record<string, [number, number, string]>;
type Pack = "solid" | "brands";
const packs: Partial<Record<Pack, Paths>> = {};
const loading: Partial<Record<Pack, Promise<Paths>>> = {};
const packOf = (id: string): Pack => (id.startsWith("fab:") ? "brands" : "solid");

export function loadIcons(pack: Pack): Promise<Paths> {
  loading[pack] ??= (pack === "solid" ? import("./iconPaths.solid.ts") : import("./iconPaths.brands.ts")).then((m) => (packs[pack] = m.default));
  return loading[pack]!;
}

export const iconPath = (id: string) => packs[packOf(id)]?.[id.slice(id.indexOf(":") + 1)];

/** the drawing of a bank icon; undefined for a moment while its pack loads */
export function useIconPath(id: string) {
  const [, tick] = useState(0);
  const pack = packOf(id);
  useEffect(() => {
    if (!packs[pack]) void loadIcons(pack).then(() => tick((n) => n + 1));
  }, [pack]);
  return iconPath(id);
}

/** re-renders once the given packs are in (for the picker, which shows hundreds at once) */
export function useIconPacks(want: Pack[]) {
  const [, tick] = useState(0);
  const key = want.join(",");
  useEffect(() => {
    const missing = want.filter((p) => !packs[p]);
    if (missing.length) void Promise.all(missing.map(loadIcons)).then(() => tick((n) => n + 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return want.every((p) => packs[p]);
}
