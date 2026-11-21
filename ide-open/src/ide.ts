import { basename } from "node:path";

export const IDE_IDS = ["antigravity-ide", "vscode", "cursor", "codenix"] as const;
export type IdeId = (typeof IDE_IDS)[number];

export interface IdeInfo {
  id: IdeId;
  label: string;
  isWeb: boolean;
}

export const IDES: readonly IdeInfo[] = [
  { id: "antigravity-ide", label: "Antigravity IDE", isWeb: false },
  { id: "vscode", label: "VS Code", isWeb: false },
  { id: "cursor", label: "Cursor", isWeb: false },
  { id: "codenix", label: "Codenix", isWeb: true },
] as const;

export const DEFAULT_IDE: IdeId = "antigravity-ide";

const SSH_HOST_PATTERN = /^[A-Za-z0-9._-]+$/;
const CONTROL_CHAR_PATTERN = /[\0\r\n]/;

export function isIdeId(value: string): value is IdeId {
  return (IDE_IDS as readonly string[]).includes(value);
}

export function parseIde(raw: string | null | undefined): IdeId | null {
  if (raw === undefined || raw === null) return DEFAULT_IDE;
  const trimmed = raw.trim();
  if (trimmed === "") return DEFAULT_IDE;
  if (!isIdeId(trimmed)) return null;
  return trimmed;
}

export function getIdeInfo(id: IdeId): IdeInfo {
  const found = IDES.find((ide) => ide.id === id);
  return found ?? IDES[0]!;
}

export function normalizeHost(raw: string | null | undefined, defaultHost: string): string | null {
  if (raw === undefined || raw === null) return defaultHost;
  const trimmed = raw.trim();
  if (trimmed === "") return defaultHost;
  if (!SSH_HOST_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function normalizePath(raw: string | null | undefined, homeDir: string): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (CONTROL_CHAR_PATTERN.test(trimmed)) return null;

  let expanded = trimmed;
  if (expanded === "~") {
    expanded = homeDir;
  } else if (expanded.startsWith("~/")) {
    expanded = `${homeDir}${expanded.slice(1)}`;
  }

  if (!expanded.startsWith("/")) return null;

  const collapsed = expanded.replace(/\/+/g, "/");
  if (collapsed === "/") return "/";
  return collapsed.replace(/\/+$/, "");
}

export function defaultLabelForPath(path: string): string {
  if (path === "/") return "/";
  const name = basename(path);
  return name || path;
}

function encodeUriPath(path: string): string {
  const segments = path.split("/");
  const encoded = segments.map((segment) => encodeURIComponent(segment));
  return encoded.join("/");
}

export function buildIdeUri(ide: IdeId, host: string, path: string): string {
  if (ide === "codenix") {
    const encodedFolder = encodeURIComponent(path);
    return `https://codenix.s77.io/?folder=${encodedFolder}`;
  }

  const encodedHost = encodeURIComponent(host);
  const encodedPath = encodeUriPath(path);
  return `${ide}://vscode-remote/ssh-remote+${encodedHost}${encodedPath}`;
}

export function buildAllIdeUris(host: string, path: string): Record<IdeId, string> {
  return {
    "antigravity-ide": buildIdeUri("antigravity-ide", host, path),
    vscode: buildIdeUri("vscode", host, path),
    cursor: buildIdeUri("cursor", host, path),
    codenix: buildIdeUri("codenix", host, path),
  };
}

export function buildOpenUrlById(publicBaseUrl: string, id: string): string {
  const encodedId = encodeURIComponent(id);
  return `${publicBaseUrl}/?id=${encodedId}`;
}

export function buildOpenUrlByPath(publicBaseUrl: string, path: string, ide?: IdeId): string {
  const params = new URLSearchParams({ path });
  if (ide && ide !== DEFAULT_IDE) {
    params.set("ide", ide);
  }
  return `${publicBaseUrl}/?${params.toString()}`;
}
