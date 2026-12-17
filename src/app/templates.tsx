
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { useApi } from '../api/hooks';
import { Template } from '../api/types';
import { Badge, Card, Chips, Empty, ErrorBox, Loading, Screen, SearchBar, T } from '../ui/kit';
import { radius, usePalette } from '../ui/theme';

function compose(t: Template): string {
  const name = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
  const env = (t.env ?? []).map((e) => `      - ${e.name}=\${${e.name}}`);
  return [
    'services:',
    `  ${name}:`,
    `    image: ${t.image}`,
    '    restart: unless-stopped',
    ...(env.length ? ['    environment:', ...env] : []),
    '',
  ].join('\n');
}

/** Portainer's app templates: a container template becomes a one-service compose file, a stack
 * template opens with its Git repository; both go through the new-stack screen to check. */
export default function Templates() {
  const p = usePalette();
  const q = useApi(['templates'], (api) => api.templates(), { needsEnv: false });
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('all');
  const cats = useMemo(() => {
    const all = new Set<string>();
    for (const t of q.data ?? []) for (const c of t.categories ?? []) all.add(c);
    return [...all].sort();
  }, [q.data]);
  const shown = (q.data ?? []).filter(
    (t) =>
      (cat === 'all' || t.categories?.includes(cat)) &&
      (!search || `${t.title} ${t.description}`.toLowerCase().includes(search.toLowerCase())) &&
      (t.type === 1 ? !!t.image : !!t.repository),
  );
  const open = (t: Template) => {
    const name = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const env = (t.env ?? []).map((e) => `${e.name}=${e.default ?? ''}`).join('\n');
    if (t.type === 1) router.push({ pathname: '/stack/new', params: { name, compose: compose(t), env } });
    else router.push({ pathname: '/stack/new', params: { name, repo: t.repository!.url, file: t.repository!.stackfile, env } });
  };
  return (
    <Screen onRefresh={() => q.refetch()}>
      <SearchBar value={search} onChange={setSearch} placeholder="Search templates" />
      {cats.length > 0 && <Chips value={cat} onChange={setCat} options={[{ key: 'all', label: 'All' }, ...cats.map((c) => ({ key: c, label: c }))]} />}
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.data && shown.length === 0 && <Empty icon="apps-outline" title="No templates" />}
      {shown.map((t, i) => (
        <Card key={`${t.title}${i}`} delay={i * 20} onPress={() => open(t)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: p.input, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {t.logo ? <Image source={{ uri: t.logo }} style={{ width: 34, height: 34 }} resizeMode="contain" /> : null}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T weight="700" lines={1}>
              {t.title}
            </T>
            <T size={13} dim lines={2}>
              {t.description}
            </T>
          </View>
          <Badge label={t.type === 1 ? 'App' : 'Stack'} tone={t.type === 1 ? 'blue' : 'accent'} />
        </Card>
      ))}
    </Screen>
  );
}
