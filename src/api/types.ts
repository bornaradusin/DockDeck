/** The parts of Portainer's and Docker's API answers DockDeck reads. */

export type Snapshot = {
  Time: number;
  DockerVersion: string;
  Swarm: boolean;
  TotalCPU: number;
  TotalMemory: number;
  RunningContainerCount: number;
  StoppedContainerCount: number;
  HealthyContainerCount: number;
  UnhealthyContainerCount: number;
  VolumeCount: number;
  ImageCount: number;
  ServiceCount: number;
  StackCount: number;
};

/** Portainer calls an environment an "endpoint" in its API. */
export type Environment = {
  Id: number;
  Name: string;
  Type: number; // 1 Docker, 2 Agent, 3 Azure, 4 Edge agent, 5 Kubernetes local, 6 Kubernetes agent, 7 Edge Kubernetes
  URL: string;
  Status: number; // 1 up, 2 down
  Snapshots?: Snapshot[];
};

export const isKubernetes = (env: Environment) => env.Type === 5 || env.Type === 6 || env.Type === 7;

export type Port = { IP?: string; PrivatePort: number; PublicPort?: number; Type: string };

export type ContainerSummary = {
  Id: string;
  Names: string[];
  Image: string;
  ImageID: string;
  Command: string;
  Created: number;
  State: string; // running, exited, paused, restarting, created, dead
  Status: string; // "Up 3 hours (healthy)"
  Ports: Port[];
  Labels: Record<string, string>;
  Mounts?: { Type: string; Name?: string; Source: string; Destination: string }[];
};

export type ContainerDetail = {
  Id: string;
  Name: string;
  Created: string;
  Image: string;
  RestartCount: number;
  State: {
    Status: string;
    Running: boolean;
    Paused: boolean;
    Restarting: boolean;
    ExitCode: number;
    StartedAt: string;
    FinishedAt: string;
    Health?: { Status: string; FailingStreak: number; Log?: { Start: string; ExitCode: number; Output: string }[] };
  };
  Config: {
    Image: string;
    Hostname: string;
    Env?: string[];
    Cmd?: string[] | null;
    Entrypoint?: string[] | null;
    Labels?: Record<string, string>;
    Tty: boolean;
    WorkingDir?: string;
    User?: string;
  };
  HostConfig: {
    RestartPolicy?: { Name: string; MaximumRetryCount: number };
    PortBindings?: Record<string, { HostIp: string; HostPort: string }[] | null>;
    NetworkMode?: string;
    Privileged?: boolean;
    Memory?: number;
    NanoCpus?: number;
  };
  Mounts: { Type: string; Name?: string; Source: string; Destination: string; Mode: string; RW: boolean }[];
  NetworkSettings: {
    Networks: Record<string, { IPAddress: string; Gateway: string; MacAddress: string; NetworkID: string }>;
    Ports?: Record<string, { HostIp: string; HostPort: string }[] | null>;
  };
};

export type ContainerStats = {
  read: string;
  cpu_stats: { cpu_usage: { total_usage: number }; system_cpu_usage?: number; online_cpus?: number };
  precpu_stats: { cpu_usage: { total_usage: number }; system_cpu_usage?: number };
  memory_stats: { usage?: number; limit?: number; stats?: Record<string, number> };
  networks?: Record<string, { rx_bytes: number; tx_bytes: number }>;
  blkio_stats?: { io_service_bytes_recursive?: { op: string; value: number }[] | null };
  pids_stats?: { current?: number };
};

export type ImageSummary = {
  Id: string;
  RepoTags: string[] | null;
  RepoDigests: string[] | null;
  Created: number;
  Size: number;
  Containers: number;
};

export type ImageDetail = {
  Id: string;
  RepoTags: string[];
  Created: string;
  Size: number;
  Architecture: string;
  Os: string;
  Config: { Env?: string[]; Cmd?: string[] | null; Entrypoint?: string[] | null; ExposedPorts?: Record<string, object>; Labels?: Record<string, string> | null };
};

export type ImageHistory = { Id: string; Created: number; CreatedBy: string; Size: number; Comment: string };

export type Volume = {
  Name: string;
  Driver: string;
  Mountpoint: string;
  CreatedAt?: string;
  Labels: Record<string, string> | null;
  Scope: string;
  UsageData?: { Size: number; RefCount: number } | null;
};

export type Network = {
  Id: string;
  Name: string;
  Driver: string;
  Scope: string;
  Internal: boolean;
  Attachable: boolean;
  Created: string;
  IPAM?: { Config?: { Subnet?: string; Gateway?: string }[] };
  Containers?: Record<string, { Name: string; IPv4Address: string; MacAddress: string }>;
  Labels?: Record<string, string>;
};

export type Stack = {
  Id: number;
  Name: string;
  Type: number; // 1 Swarm, 2 Compose, 3 Kubernetes
  EndpointId: number;
  SwarmId?: string;
  Status: number; // 1 active, 2 inactive
  Env: { name: string; value: string }[] | null;
  CreationDate: number;
  UpdateDate: number;
  CreatedBy?: string;
  UpdatedBy?: string;
  GitConfig?: { URL: string; ReferenceName: string; ConfigFilePath: string; ConfigHash?: string } | null;
  AutoUpdate?: { Interval?: string; Webhook?: string } | null;
};

export type DockerEvent = {
  Type: string;
  Action: string;
  Actor: { ID: string; Attributes: Record<string, string> };
  time: number;
  timeNano: number;
};

export type DockerInfo = {
  Name: string;
  ServerVersion: string;
  OperatingSystem: string;
  KernelVersion: string;
  Architecture: string;
  NCPU: number;
  MemTotal: number;
  Containers: number;
  ContainersRunning: number;
  ContainersPaused: number;
  ContainersStopped: number;
  Images: number;
  Driver: string;
  DockerRootDir: string;
  Swarm?: { LocalNodeState: string; NodeID?: string; ControlAvailable?: boolean; Nodes?: number; Managers?: number };
};

export type DiskUsage = {
  LayersSize: number;
  Images: { Size: number; SharedSize: number; Containers: number }[] | null;
  Containers: { SizeRw?: number }[] | null;
  Volumes: { UsageData?: { Size: number } }[] | null;
  BuildCache: { Size: number; InUse: boolean }[] | null;
};

export type Template = {
  id?: number;
  type: number; // 1 container, 2 swarm stack, 3 compose stack
  title: string;
  description: string;
  logo?: string;
  categories?: string[];
  image?: string;
  repository?: { url: string; stackfile: string };
  env?: { name: string; label?: string; default?: string; description?: string }[];
};
