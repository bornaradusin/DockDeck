import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { T } from './kit';
import { usePalette } from './theme';

/** A small area chart of the last values, newest on the right. */
export function AreaChart({ values, max, color, height = 70 }: { values: number[]; max?: number; color?: string; height?: number }) {
  const p = usePalette();
  const [width, setWidth] = useState(0);
  const c = color ?? p.accent;
  const top = Math.max(max ?? 0, ...values, 1e-9);
  const n = Math.max(values.length, 2);
  const pts = values.map((v, i) => [(i / (n - 1)) * width, height - (Math.max(0, v) / top) * (height - 4) - 2] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0].toFixed(1)},${height} L${pts[0][0].toFixed(1)},${height} Z` : '';
  const id = `g${c.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && pts.length > 1 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c} stopOpacity={0.35} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill={`url(#${id})`} />
          <Path d={line} stroke={c} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <T faint size={12}>
            Collecting…
          </T>
        </View>
      )}
    </View>
  );
}

/** A ring showing a share, with the number in the middle. */
export function Ring({
  value,
  size = 76,
  stroke = 8,
  color,
  label,
  labelSize = 15,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
  labelSize?: number;
}) {
  const p = usePalette();
  const c = color ?? p.accent;
  const r = (size - stroke) / 2;
  const v = Math.max(0, Math.min(100, value));
  const arc = (start: number, end: number) => {
    const a0 = (start / 100) * 2 * Math.PI - Math.PI / 2;
    const a1 = (end / 100) * 2 * Math.PI - Math.PI / 2;
    const large = end - start > 50 ? 1 : 0;
    const cx = size / 2;
    return `M${cx + r * Math.cos(a0)},${cx + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cx + r * Math.sin(a1)}`;
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Path d={arc(0, 99.99)} stroke={p.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'} strokeWidth={stroke} fill="none" />
        {v > 0.2 && <Path d={arc(0, Math.min(v, 99.99))} stroke={c} strokeWidth={stroke} fill="none" strokeLinecap="round" />}
      </Svg>
      <T size={labelSize} weight="800">
        {label ?? `${Math.round(v)}%`}
      </T>
    </View>
  );
}
