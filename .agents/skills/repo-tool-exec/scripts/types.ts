export type MountMode = 'ro' | 'rw';

export interface ToolLocalConfig {
  executable: string;
  version_args?: string[];
  version_regex?: string;
}

export interface ToolContainerConfig {
  image: string;
  mount_mode?: MountMode;
  network?: 'none' | 'bridge';
  workdir?: string;
  env?: Record<string, string>;
  entrypoint?: string;
  default_args?: string[];
  user?: string;
}

export interface ToolCatalogEntry {
  description?: string;
  local?: ToolLocalConfig;
  container?: ToolContainerConfig;
}

export interface ToolCatalog {
  version: string;
  tools: Record<string, ToolCatalogEntry>;
}

export type ExecutionStatus = 'PASS' | 'FAIL' | 'UNAVAILABLE' | 'NOT_CONFIGURED' | 'NOT_APPLICABLE';

export interface ToolExecutionResult {
  tool: string;
  command: string;
  status: ExecutionStatus;
  exit_code: number;
  stdout: string;
  stderr: string;
  execution: {
    mode: 'local' | 'container' | 'none';
    runtime?: 'host' | 'docker' | 'podman' | 'nerdctl';
    image?: string;
    executable?: string;
  };
  version: {
    requested?: string;
    resolved?: string;
  };
  message?: string;
}

export interface ExecutionOptions {
  versionReq?: string;
  repoRoot?: string;
  preferContainer?: boolean;
  captureOutput?: boolean;
  timeoutMs?: number;
}

export interface SystemDependencies {
  lookPathFn: (command: string) => string | null;
  execSyncFn: (
    cmd: string,
    args: string[],
    options?: { env?: Record<string, string>; cwd?: string; timeout?: number },
  ) => { status: number | null; stdout: string; stderr: string; error?: Error };
  fsReadFn: (filePath: string) => string;
}
