import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useFleet } from "../../api/fleet";
import { useApi, useEnvId } from "../../api/hooks";
import { ContainerSummary, Stack } from "../../api/types";
import { ago } from "../../lib/format";
import { useServers } from "../../store/servers";
import { TabHeader, useEnvironments } from "../../ui/Header";
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  IconButton,
  IconTile,
  Loading,
  Screen,
  SearchBar,
  SectionTitle,
  T,
} from "../../ui/kit";
import { space, usePalette } from "../../ui/theme";

export default function Stacks() {
  const p = usePalette();
  const envId = useEnvId();
  const stacks = useApi(["stacks"], (api) => api.stacks(), { live: true });
  const envs = useEnvironments();
  const everything = envs.showAll;
  const containers = useApi(["containers"], (api, env) => api.containers(env), {
    live: true,
    enabled: !everything,
  });
  const fleet = useFleet(envs.data, everything);
  const [search, setSearch] = useState("");

  const envName = (id: number) =>
    envs.data?.find((e) => e.Id === id)?.Name ?? `Environment ${id}`;
  const list = useMemo(
    () =>
      (stacks.data ?? [])
        .filter((s) => everything || s.EndpointId === envId)
        .filter(
          (s) => !search || s.Name.toLowerCase().includes(search.toLowerCase()),
        )
        .sort(
          (a, b) =>
            (everything
              ? envName(a.EndpointId).localeCompare(envName(b.EndpointId))
              : 0) || a.Name.localeCompare(b.Name),
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stacks.data, envId, search, everything, envs.data],
  );
  const containersOf = (env: number): ContainerSummary[] =>
    everything
      ? (fleet.data?.find((h) => h.env.Id === env)?.containers ?? [])
      : (containers.data ?? []);
  const counts = (s: Stack) => {
    const mine = containersOf(s.EndpointId).filter(
      (c) =>
        c.Labels?.["com.docker.compose.project"] === s.Name ||
        c.Labels?.["com.docker.stack.namespace"] === s.Name,
    );
    return {
      running: mine.filter((c) => c.State === "running").length,
      total: mine.length,
      unhealthy: mine.filter((c) => /\(unhealthy\)/.test(c.Status)).length,
    };
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader
        title="Stacks"
        all
        right={
          <IconButton
            icon="add-circle"
            size={28}
            onPress={() => router.push("/stack/new")}
          />
        }
      />
      <View style={{ paddingHorizontal: space.lg, paddingBottom: 6 }}>
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search stacks"
        />
      </View>
      <Screen
        onRefresh={() => (
          stacks.refetch(),
          everything ? fleet.refetch() : containers.refetch()
        )}
        refreshing={stacks.isRefetching}
      >
        {stacks.isLoading && <Loading />}
        {stacks.error && (
          <ErrorBox error={stacks.error} onRetry={() => stacks.refetch()} />
        )}
        {!stacks.isLoading && !stacks.error && list.length === 0 && (
          <Empty
            icon="layers-outline"
            title="No stacks"
            message={
              search
                ? "Nothing matches."
                : everything
                  ? "Stacks made in Portainer show here."
                  : "Stacks made in Portainer on this environment show here."
            }
          />
        )}
        {list.map((s, i) => {
          const n = counts(s);
          const active = s.Status === 1;
          const tone = !active
            ? "neutral"
            : n.unhealthy
              ? "red"
              : n.total && n.running < n.total
                ? "amber"
                : "green";
          const heading =
            everything && (i === 0 || list[i - 1].EndpointId !== s.EndpointId);
          return (
            <View key={s.Id} style={{ gap: 12 }}>
              {heading && <SectionTitle title={envName(s.EndpointId)} />}
              <Card
                delay={i * 30}
                onPress={() => {
                  // Opening a stack from the full list shows its own environment from then on.
                  if (everything)
                    useServers.getState().setEnvironment(s.EndpointId);
                  router.push(`/stack/${s.Id}`);
                }}
                style={{ gap: 10 }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <IconTile
                    icon={
                      s.GitConfig
                        ? "git-branch"
                        : s.Type === 1
                          ? "git-network"
                          : "layers"
                    }
                    tone={active ? "accent" : "neutral"}
                    size={40}
                  />
                  <View style={{ flex: 1 }}>
                    <T size={16} weight="700" lines={1}>
                      {s.Name}
                    </T>
                    <T size={13} dim>
                      {s.Type === 1 ? "Swarm" : "Compose"}
                      {s.GitConfig ? " · from Git" : ""} · updated{" "}
                      {ago(s.UpdateDate || s.CreationDate)}
                    </T>
                  </View>
                  <Badge
                    label={!active ? "Stopped" : `${n.running}/${n.total}`}
                    tone={tone}
                  />
                </View>
              </Card>
            </View>
          );
        })}
      </Screen>
    </View>
  );
}
