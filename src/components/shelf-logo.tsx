import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

// Ported from nons-library's ShelfLogo.tsx (src/components/branding) — the
// two nons-client pillars flanking a centre "!" (a tall bar with the brand
// circle as its dot). `color` plays the role currentColor plays on web.
export function ShelfLogo({ size = 22, color = '#000' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="86 89 340 340" fill={color}>
      <G transform="translate(89.6, 89.6) scale(0.65)">
        <Path
          d="m 281.77771,168.55891 a 58.151039,58.151039 47.226629 0 1 55.84784,60.36644 v 137.13181 h -55.84784 z"
          transform="matrix(2.446384,0,0,2.4904064,-337.33813,-404.93892)"
        />
        <Path
          d="m 281.77771,168.55891 a 58.151039,58.151039 47.226629 0 1 55.84784,60.36644 v 137.13181 h -55.84784 z"
          transform="matrix(-2.446384,0,0,2.4904064,837.74641,-411.14917)"
        />
      </G>
      <Rect x={211} y={112} width={90} height={200} rx={16} />
      <Circle cx={256} cy={376} r={42} />
    </Svg>
  );
}
