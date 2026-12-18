import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Image, RefreshControl, View } from 'react-native';
import { useApi } from '../api/hooks';
import { Template } from '../api/types';
import { Badge, Card, Chips, Empty, ErrorBox, Loading, SearchBar, T, usePullRefresh } from '../ui/kit';
import { radius, space, usePalette } from '../ui/theme';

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

/** Template descriptions are often Markdown: links, emphasis and HTML shown as plain text. */
function plain(text = ''): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A template's logo, or its first letter when it has none or the logo doesn't load. */
function Logo({ uri, title }: { uri?: string; title: string }) {
  const p = usePalette();
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: p.input, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: 34, height: 34 }} resizeMode="contain" onError={() => setFailed(true)} />
      ) : (
        <T weight="800" size={18} dim>
          {title.trim().charAt(0).toUpperCase()}
        </T>
      )}
    </View>
  );
}

/** Portainer's app templates: a container template becomes a one-service compose file, a stack
 * template opens with its Git repository; both go through the new-stack screen to check.
 * The list only draws the rows on screen: template lists can hold hundreds of apps. */
export default function Templates() {
  const p = usePalette();
  const q = useApi(['templates'], (api) => api.templates(), { needsEnv: false });
  const pull = usePullRefresh(q.isRefetching, () => void q.refetch());
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('all');

  const usable = useMemo(() => {
    const seen = new Set<string>();
    return (q.data ?? [])
      .filter((t) => (t.type === 1 ? !!t.image : !!t.repository))
      .map((t) => ({ ...t, about: plain(t.description) }))
      .filter((t) => {
        const key = `${t.type}|${t.title}|${t.image ?? t.repository?.url}`;
        return seen.has(key) ? false : (seen.add(key), true);
      })
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }, [q.data]);

  // Categories by how many templates they hold, the biggest first.
  const cats = useMemo(() => {
    const count = new Map<string, number>();
    for (const t of usable) for (const c of t.categories ?? []) count.set(c, (count.get(c) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [usable]);

  const s = search.trim().toLowerCase();
  const shown = usable.filter((t) => (cat === 'all' || t.categories?.includes(cat)) && (!s || `${t.title} ${t.about}`.toLowerCase().includes(s)));

  const open = (t: Template) => {
    const name = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const env = (t.env ?? []).map((e) => `${e.name}=${e.default ?? ''}`).join('\n');
    if (t.type === 1) router.push({ pathname: '/stack/new', params: { name, compose: compose(t), env } });
    else router.push({ pathname: '/stack/new', params: { name, repo: t.repository!.url, file: t.repository!.stackfile, env } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: 10, paddingBottom: 8 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search templates" />
        {cats.length > 0 && (
          <Chips
            value={cat}
            onChange={setCat}
            options={[{ key: 'all', label: 'All', count: usable.length }, ...cats.map(([c, n]) => ({ key: c, label: c, count: n }))]}
          />
        )}
        {q.data && (
          <T size={13} faint>
            {shown.length === usable.length ? `${usable.length} templates` : `${shown.length} of ${usable.length} templates`}
          </T>
        )}
      </View>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(t, i) => `${t.type}|${t.title}|${i}`}
          contentContainerStyle={{ padding: space.lg, paddingTop: 4, paddingBottom: 120, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          refreshControl={<RefreshControl {...pull} tintColor={p.accent} />}
          ListEmptyComponent={<Empty icon="apps-outline" title="No templates" message={s || cat !== 'all' ? 'Nothing matches.' : undefined} />}
          renderItem={({ item: t }) => (
            <Card still onPress={() => open(t)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
              <Logo uri={t.logo} title={t.title} />
              <View style={{ flex: 1, gap: 3 }}>
                <T weight="700" lines={1}>
                  {t.title}
                </T>
                {!!t.about && (
                  <T size={13} dim lines={2}>
                    {t.about}
                  </T>
                )}
              </View>
              <Badge label={t.type === 1 ? 'App' : 'Stack'} tone={t.type === 1 ? 'blue' : 'accent'} />
            </Card>
          )}
        />
      )}
    </View>
  );
}
