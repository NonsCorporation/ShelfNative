import { SvgXml } from 'react-native-svg';

import { AWARD_ICON_SVGS } from '@/lib/award-icons';

// Mirrors nons-library's AwardIcon.tsx: one flat line-art SVG per award body,
// recolored to `color` (gold for a winner, muted for a nominee) instead of
// shipping a separate asset per color. Web does this with a CSS mask; RN has
// no such primitive, so the SVGs are pre-processed at copy time (see
// lib/award-icons.ts) to swap their black paint for a `__C__` placeholder,
// substituted here for the real color before handing the XML to react-native-svg.
const KNOWN = new Set(Object.keys(AWARD_ICON_SVGS));

export default function AwardIcon({
  bodyKey,
  color,
  size = 28,
}: {
  /** The award body's key (e.g. "golden_globe") — mapped to an SVG asset. */
  bodyKey: string;
  color: string;
  size?: number;
}) {
  const derived = bodyKey.replace(/_/g, '-');
  const slug = KNOWN.has(derived) ? derived : 'trophy';
  const xml = AWARD_ICON_SVGS[slug].replaceAll('__C__', color);

  return <SvgXml xml={xml} width={size} height={size} />;
}
