import Svg, { Circle, G, Line, Mask, Path, Rect } from 'react-native-svg';

// Ported from nons-native's boring-avatar.tsx, which itself reimplements the
// "boring-avatars" algorithm used by nons-client/nons-library
// (src/components/ui/BoringAvatar.tsx) with react-native-svg so seeds render
// consistently across web and native.

const COLORS = ['#6768ab', '#080808', '#4A90A4', '#ff7b00', '#39ff9c', '#E8F0F3'];

function getNumber(name: string): number {
  return Array.from(name ?? '').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
}

function getDigit(number: number, ntn: number): number {
  return Math.floor((number / Math.pow(10, ntn)) % 10);
}

function getBoolean(number: number, ntn: number): boolean {
  return !(getDigit(number, ntn) % 2);
}

function getUnit(number: number, range: number, index?: number): number {
  const value = number % range;
  if (index && getDigit(number, index) % 2 === 0) return -value;
  return value;
}

function getRandomColor(number: number, colors: string[]): string {
  return colors[number % colors.length];
}

interface BoringAvatarProps {
  name: string;
  size?: number;
  variant?: 'bauhaus' | 'ring';
  square?: boolean;
}

const BAUHAUS_ELEMENTS = 4;
const BAUHAUS_SIZE = 80;

function AvatarBauhaus({ name, size, square }: Required<Omit<BoringAvatarProps, 'variant'>>) {
  const numFromName = getNumber(name);
  const properties = Array.from({ length: BAUHAUS_ELEMENTS }, (_, i) => ({
    color: getRandomColor(numFromName + i, COLORS),
    translateX: getUnit(numFromName * (i + 1), BAUHAUS_SIZE / 2 - (i + 17), 1),
    translateY: getUnit(numFromName * (i + 1), BAUHAUS_SIZE / 2 - (i + 17), 2),
    rotate: getUnit(numFromName * (i + 1), 360),
    isSquare: getBoolean(numFromName, 2),
  }));

  return (
    <Svg viewBox={`0 0 ${BAUHAUS_SIZE} ${BAUHAUS_SIZE}`} width={size} height={size} fill="none">
      <Mask id="mask__bauhaus" maskUnits="userSpaceOnUse" x={0} y={0} width={BAUHAUS_SIZE} height={BAUHAUS_SIZE}>
        <Rect width={BAUHAUS_SIZE} height={BAUHAUS_SIZE} rx={square ? undefined : BAUHAUS_SIZE * 2} fill="white" />
      </Mask>
      <G mask="url(#mask__bauhaus)">
        <Rect width={BAUHAUS_SIZE} height={BAUHAUS_SIZE} fill={properties[0].color} />
        <Rect
          x={(BAUHAUS_SIZE - 60) / 2}
          y={(BAUHAUS_SIZE - 20) / 2}
          width={BAUHAUS_SIZE}
          height={properties[1].isSquare ? BAUHAUS_SIZE : BAUHAUS_SIZE / 8}
          fill={properties[1].color}
          transform={`translate(${properties[1].translateX} ${properties[1].translateY}) rotate(${properties[1].rotate} ${BAUHAUS_SIZE / 2} ${BAUHAUS_SIZE / 2})`}
        />
        <Circle
          cx={BAUHAUS_SIZE / 2}
          cy={BAUHAUS_SIZE / 2}
          r={BAUHAUS_SIZE / 5}
          fill={properties[2].color}
          transform={`translate(${properties[2].translateX} ${properties[2].translateY})`}
        />
        <Line
          x1={0}
          y1={BAUHAUS_SIZE / 2}
          x2={BAUHAUS_SIZE}
          y2={BAUHAUS_SIZE / 2}
          strokeWidth={2}
          stroke={properties[3].color}
          transform={`translate(${properties[3].translateX} ${properties[3].translateY}) rotate(${properties[3].rotate} ${BAUHAUS_SIZE / 2} ${BAUHAUS_SIZE / 2})`}
        />
      </G>
    </Svg>
  );
}

const RING_SIZE = 90;
const RING_COLORS = 5;

function AvatarRing({ name, size, square }: Required<Omit<BoringAvatarProps, 'variant'>>) {
  const numFromName = getNumber(name);
  const shuffle = Array.from({ length: RING_COLORS }, (_, i) => getRandomColor(numFromName + (i + 1), COLORS));
  const c = [shuffle[0], shuffle[1], shuffle[1], shuffle[2], shuffle[2], shuffle[3], shuffle[3], shuffle[0], shuffle[4]];

  return (
    <Svg viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} width={size} height={size} fill="none">
      <Mask id="mask__ring" maskUnits="userSpaceOnUse" x={0} y={0} width={RING_SIZE} height={RING_SIZE}>
        <Rect width={RING_SIZE} height={RING_SIZE} rx={square ? undefined : RING_SIZE * 2} fill="white" />
      </Mask>
      <G mask="url(#mask__ring)">
        <Path d="M0 0h90v45H0z" fill={c[0]} />
        <Path d="M0 45h90v45H0z" fill={c[1]} />
        <Path d="M83 45a38 38 0 00-76 0h76z" fill={c[2]} />
        <Path d="M83 45a38 38 0 01-76 0h76z" fill={c[3]} />
        <Path d="M77 45a32 32 0 10-64 0h64z" fill={c[4]} />
        <Path d="M77 45a32 32 0 11-64 0h64z" fill={c[5]} />
        <Path d="M71 45a26 26 0 00-52 0h52z" fill={c[6]} />
        <Path d="M71 45a26 26 0 01-52 0h52z" fill={c[7]} />
        <Circle cx={45} cy={45} r={23} fill={c[8]} />
      </G>
    </Svg>
  );
}

export default function BoringAvatar({ name, size = 40, variant = 'bauhaus', square = false }: BoringAvatarProps) {
  if (variant === 'ring') return <AvatarRing name={name} size={size} square={square} />;
  return <AvatarBauhaus name={name} size={size} square={square} />;
}
