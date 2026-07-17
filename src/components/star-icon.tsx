import Svg, { Path } from 'react-native-svg';

// Five-pointed star outline, ported from the shape react-icons' Fa*Star
// icons use (24x24 viewBox). Rendered via react-native-svg rather than a
// Unicode "★" glyph so the empty/half state can be a true stroked outline
// instead of a dimmed filled glyph — glyph fonts have no separate outline
// codepoint that's reliable across platforms (see star-row.tsx).
const STAR_PATH =
  'M12 .587l3.668 7.568 8.332 1.151-6.064 5.828 1.48 8.279L12 19.771l-7.416 3.642 1.48-8.279-6.064-5.828 8.332-1.151z';

export function StarIcon({
  size,
  color,
  filled,
  strokeWidth = 1,
}: {
  size: number;
  color: string;
  filled: boolean;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={STAR_PATH}
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
        // SVG's default miter limit (4) bevels off the star's acute inner
        // points instead of rendering them fully pointed — raise it so the
        // re-entrant corners stay sharp.
        strokeMiterlimit={10}
      />
    </Svg>
  );
}
