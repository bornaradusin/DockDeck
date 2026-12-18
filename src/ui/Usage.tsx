// The CPU and memory circles, shared by Home and the Hosts tab.
import { View } from 'react-native';
import { bytes } from '../lib/format';
import { Ring } from './Chart';
import { T } from './kit';
import { usePalette } from './theme';

/** Amber from 70%, red from 90%. */
export function useLoadColor() {
  const p = usePalette();
  return (v: number, base: string) => (v >= 90 ? p.red : v >= 70 ? p.amber : base);
}

/** A CPU circle and a memory circle side by side, with what they measure under them. */
export function UsagePair({
  cpu,
  coresUsed,
  cores,
  memory,
  memoryUsed,
  memTotal,
  size = 96,
  waiting,
}: {
  cpu: number;
  coresUsed: number;
  cores: number;
  memory: number;
  memoryUsed: number;
  memTotal: number;
  size?: number;
  /** Shown under the circles before the first reading. */
  waiting?: string;
}) {
  const p = usePalette();
  const color = useLoadColor();
  const big = size >= 90;
  const one = (label: string, value: number, base: string, sub: string) => (
    <View style={{ alignItems: 'center', gap: big ? 8 : 5, flex: 1 }}>
      <Ring value={waiting ? 0 : value} size={size} stroke={big ? 10 : 7} color={color(value, base)} label={waiting ? '…' : `${Math.round(value)}%`} labelSize={big ? 20 : 15} />
      <T weight="700" size={big ? 15 : 13}>
        {label}
      </T>
      <T size={12} dim lines={1}>
        {waiting ?? sub}
      </T>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
      {one('CPU', cpu, p.accent, `${coresUsed.toFixed(1)} of ${cores} cores`)}
      {one('Memory', memory, p.green, `${bytes(memoryUsed)} of ${bytes(memTotal)}`)}
    </View>
  );
}
