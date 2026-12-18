import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tap } from '../lib/feedback';
import { Palette, mono, radius, space, usePalette } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function T({
  children,
  size = 15,
  weight = '400',
  color,
  dim,
  faint,
  mono: isMono,
  style,
  lines,
  selectable,
}: {
  children: ReactNode;
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
  dim?: boolean;
  faint?: boolean;
  mono?: boolean;
  style?: StyleProp<TextStyle>;
  lines?: number;
  selectable?: boolean;
}) {
  const p = usePalette();
  return (
    <Text
      numberOfLines={lines}
      selectable={selectable}
      style={[
        { fontSize: size, fontWeight: weight, color: color ?? (faint ? p.textFaint : dim ? p.textDim : p.text) },
        isMono && { fontFamily: mono },
        style,
      ]}>
      {children}
    </Text>
  );
}

/** Pull to refresh: the spinner shows for the user's own pull, until that refresh is done, and
 * not for the refreshes the screens make by themselves every few seconds. */
export function usePullRefresh(refreshing: boolean, onRefresh?: () => void) {
  const [pulled, setPulled] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!pulled) return;
    if (refreshing) {
      started.current = true;
      return;
    }
    // Done, or the refresh never started (nothing to fetch): let the spinner go.
    const t = setTimeout(() => setPulled(false), started.current ? 0 : 600);
    return () => clearTimeout(t);
  }, [pulled, refreshing]);
  return {
    refreshing: pulled,
    onRefresh: () => {
      started.current = false;
      setPulled(true);
      onRefresh?.();
    },
  };
}

export function Screen({
  children,
  onRefresh,
  refreshing = false,
  padded = true,
  scroll = true,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  padded?: boolean;
  scroll?: boolean;
}) {
  const p = usePalette();
  const pull = usePullRefresh(refreshing, onRefresh);
  if (!scroll) return <View style={{ flex: 1, backgroundColor: p.bg }}>{children}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={padded ? { padding: space.lg, paddingBottom: 120, gap: space.md } : { paddingBottom: 120 }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={p.accent} /> : undefined}>
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  onPress,
  onLongPress,
  delay = 0,
  still,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** No fade-in: for long lists, where rows appear as they scroll in. */
  still?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  delay?: number;
}) {
  const p = usePalette();
  const body = (pressed: boolean) => (
    <View
      style={[
        {
          backgroundColor: p.card,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: p.cardBorder,
          padding: space.lg,
          opacity: pressed ? 0.7 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}>
      {children}
    </View>
  );
  return (
    <Animated.View entering={still ? undefined : FadeInDown.duration(260).delay(Math.min(delay, 400))}>
      {onPress || onLongPress ? (
        <Pressable
          onPress={() => {
            tap();
            onPress?.();
          }}
          onLongPress={onLongPress}>
          {({ pressed }) => body(pressed)}
        </Pressable>
      ) : (
        body(false)
      )}
    </Animated.View>
  );
}

type Tone = 'accent' | 'green' | 'red' | 'amber' | 'blue' | 'neutral';

export function toneColors(p: Palette, tone: Tone): [string, string] {
  switch (tone) {
    case 'green':
      return [p.green, p.greenSoft];
    case 'red':
      return [p.red, p.redSoft];
    case 'amber':
      return [p.amber, p.amberSoft];
    case 'blue':
      return [p.blue, p.blueSoft];
    case 'accent':
      return [p.accent, p.accentSoft];
    default:
      return [p.textDim, p.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'];
  }
}

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const p = usePalette();
  const [fg, bg] = toneColors(p, tone);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      {icon && <Ionicons name={icon} size={11} color={fg} />}
      <Text style={{ color: fg, fontSize: 11.5, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  const p = usePalette();
  const [fg, bg] = toneColors(p, tone);
  return (
    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fg }} />
    </View>
  );
}

export function Button({
  title,
  onPress,
  icon,
  tone = 'accent',
  variant = 'solid',
  loading,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  tone?: Tone;
  variant?: 'solid' | 'soft' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  const [fg, soft] = toneColors(p, tone);
  const bg = variant === 'solid' ? fg : variant === 'soft' ? soft : 'transparent';
  const color = variant === 'solid' ? '#fff' : fg;
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.md,
          paddingVertical: small ? 8 : 13,
          paddingHorizontal: small ? 12 : 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <Ionicons name={icon} size={small ? 15 : 17} color={color} /> : null}
      <Text style={{ color, fontWeight: '600', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color, size = 22 }: { icon: IconName; onPress: () => void; color?: string; size?: number }) {
  const p = usePalette();
  return (
    <Pressable
      hitSlop={10}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: 4 })}>
      <Ionicons name={icon} size={size} color={color ?? p.accent} />
    </Pressable>
  );
}

export function Row({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron,
  last,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  last?: boolean;
}) {
  const p = usePalette();
  const content = (pressed: boolean) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: p.separator,
        opacity: pressed ? 0.6 : 1,
      }}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === 'string' ? (
          <T weight="500" lines={1}>
            {title}
          </T>
        ) : (
          title
        )}
        {typeof subtitle === 'string' ? (
          <T size={13} dim lines={2}>
            {subtitle}
          </T>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={16} color={p.textFaint} />}
    </View>
  );
  if (!onPress) return content(false);
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}>
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

export function KeyValue({ k, v, mono: isMono, last }: { k: string; v: ReactNode; mono?: boolean; last?: boolean }) {
  const p = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: space.lg,
        paddingVertical: 9,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: p.separator,
      }}>
      <T dim size={14}>
        {k}
      </T>
      {typeof v === 'string' || typeof v === 'number' ? (
        <T size={14} mono={isMono} selectable style={{ flexShrink: 1, textAlign: 'right' }}>
          {v}
        </T>
      ) : (
        v
      )}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm, paddingHorizontal: 2 }}>
      <T size={13} weight="700" dim style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
        {title}
      </T>
      {action}
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: p.input, borderRadius: radius.md, padding: 3 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              tap();
              onChange(o.key);
            }}
            style={{ flex: 1, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: on ? p.card : 'transparent', alignItems: 'center' }}>
            <T size={13} weight={on ? '700' : '500'} color={on ? p.text : p.textDim}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label?: string; hint?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {label && (
        <T size={13} weight="600" dim>
          {label}
        </T>
      )}
      <TextInput
        placeholderTextColor={p.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        style={[
          {
            backgroundColor: p.input,
            color: p.text,
            borderRadius: radius.md,
            paddingHorizontal: 14,
            paddingVertical: 12,
            fontSize: 15,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: p.cardBorder,
          },
          props.style,
        ]}
      />
      {hint && (
        <T size={12} faint>
          {hint}
        </T>
      )}
    </View>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (s: string) => void; placeholder?: string }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: p.input, borderRadius: radius.md, paddingHorizontal: 12 }}>
      <Ionicons name="search" size={17} color={p.textFaint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={p.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={{ flex: 1, color: p.text, paddingVertical: 10, fontSize: 15 }}
      />
      {!!value && <IconButton icon="close-circle" size={18} color={p.textFaint} onPress={() => onChange('')} />}
    </View>
  );
}

export function Chips<K extends string>({ options, value, onChange }: { options: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  const p = usePalette();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              tap();
              onChange(o.key);
            }}
            style={{
              paddingHorizontal: 13,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: on ? p.accent : p.card,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: on ? p.accent : p.cardBorder,
            }}>
            <T size={13} weight="600" color={on ? '#fff' : p.textDim}>
              {o.label}
              {o.count !== undefined ? `  ${o.count}` : ''}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Empty({ icon = 'cube-outline', title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const p = usePalette();
  return (
    <Animated.View entering={FadeIn} style={{ alignItems: 'center', paddingVertical: 48, gap: 10, paddingHorizontal: 24 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={30} color={p.accent} />
      </View>
      <T size={17} weight="700">
        {title}
      </T>
      {message && (
        <T dim style={{ textAlign: 'center' }}>
          {message}
        </T>
      )}
      {action}
    </Animated.View>
  );
}

export function Loading({ label }: { label?: string }) {
  const p = usePalette();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, gap: 12 }}>
      <ActivityIndicator color={p.accent} />
      {label && <T dim>{label}</T>}
    </View>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Empty
      icon="cloud-offline-outline"
      title="Couldn't load this"
      message={error instanceof Error ? error.message : String(error)}
      action={onRetry ? <Button title="Try again" icon="refresh" variant="soft" onPress={onRetry} /> : undefined}
    />
  );
}

export type SheetAction = { label: string; icon: IconName; tone?: Tone; onPress: () => void; hidden?: boolean };

/** A bottom sheet of actions, as a long press or a ⋯ button opens. */
export function ActionSheet({ visible, title, subtitle, actions, onClose }: { visible: boolean; title?: string; subtitle?: string; actions: SheetAction[]; onClose: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible && (
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={StyleSheet.absoluteFill}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={onClose} />
          </Animated.View>
          <Animated.View
            entering={SlideInDown.springify().damping(20)}
            exiting={SlideOutDown.duration(180)}
            style={{
              backgroundColor: p.bgElevated,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingTop: 10,
              paddingBottom: insets.bottom + 12,
              paddingHorizontal: space.lg,
            }}>
            <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: p.cardBorder, marginBottom: 12 }} />
            {title && (
              <T size={17} weight="700" lines={1}>
                {title}
              </T>
            )}
            {subtitle && (
              <T size={13} dim lines={1} style={{ marginTop: 2 }}>
                {subtitle}
              </T>
            )}
            <View style={{ marginTop: 10 }}>
              {actions
                .filter((a) => !a.hidden)
                .map((a, i, all) => {
                  const [fg, bg] = toneColors(p, a.tone ?? 'accent');
                  return (
                    <Row
                      key={a.label}
                      last={i === all.length - 1}
                      onPress={() => {
                        onClose();
                        setTimeout(a.onPress, 220);
                      }}
                      left={
                        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name={a.icon} size={18} color={fg} />
                        </View>
                      }
                      title={
                        <T weight="500" color={a.tone === 'red' ? p.red : p.text}>
                          {a.label}
                        </T>
                      }
                    />
                  );
                })}
            </View>
          </Animated.View>
        </View>
      )}
    </Modal>
  );
}

export function useSheet() {
  const [state, setState] = useState<{ title?: string; subtitle?: string; actions: SheetAction[] } | null>(null);
  return {
    open: (title: string, actions: SheetAction[], subtitle?: string) => setState({ title, subtitle, actions }),
    sheet: <ActionSheet visible={!!state} title={state?.title} subtitle={state?.subtitle} actions={state?.actions ?? []} onClose={() => setState(null)} />,
  };
}

export function Stat({
  label,
  value,
  icon,
  tone = 'accent',
  sub,
  onPress,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  tone?: Tone;
  sub?: string;
  onPress?: () => void;
}) {
  const p = usePalette();
  const [fg, bg] = toneColors(p, tone);
  return (
    <View style={{ flex: 1, minWidth: 140 }}>
      <Card style={{ gap: 10, padding: 14 }} onPress={onPress}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={18} color={fg} />
          </View>
          {onPress && <Ionicons name="chevron-forward" size={16} color={p.textFaint} />}
        </View>
        <View>
          <T size={24} weight="800">
            {value}
          </T>
          <T size={13} dim>
            {label}
          </T>
          {sub && (
            <T size={12} faint>
              {sub}
            </T>
          )}
        </View>
      </Card>
    </View>
  );
}

export function Meter({ value, tone = 'accent', height = 6 }: { value: number; tone?: Tone; height?: number }) {
  const p = usePalette();
  const [fg, bg] = toneColors(p, tone);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: bg, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', backgroundColor: fg, borderRadius: height }} />
    </View>
  );
}

export function Code({ children }: { children: string }) {
  const p = usePalette();
  return (
    <ScrollView horizontal style={{ backgroundColor: p.input, borderRadius: radius.md }} contentContainerStyle={{ padding: 12 }}>
      <Text selectable style={{ fontFamily: mono, fontSize: 12.5, color: p.text }}>
        {children}
      </Text>
    </ScrollView>
  );
}

export function IconTile({ icon, tone = 'accent', size = 34 }: { icon: IconName; tone?: Tone; size?: number }) {
  const p = usePalette();
  const [fg, bg] = toneColors(p, tone);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.53} color={fg} />
    </View>
  );
}
