import { hasNonZeroNumber, hasText } from "./values.js";
import { INFLIGHT_GITHUB_STALE_MS } from "@pr-monitor/core";
import type { Snapshot } from "../model.js";
import { formatDuration } from "./time.js";

export const GITHUB_POLL_MS = 30_000;
const GITHUB_STALE_MS = INFLIGHT_GITHUB_STALE_MS;
const LOCAL_STALE_MS = 6 * 10_000;
const STREAM_STALE_MS = 2.5 * 20_000;

export interface StreamHealth {
  connected: boolean;
  lastHeardAt: number | null;
}
export interface Freshness {
  stale: boolean;
  problems: string[];
  sources: Array<[string, string]>;
}
const known = (t: number) => t > 0;
const JUST_NOW_MS = 10_000;
const ago = (t: number, wall: number) => {
  if (!known(t)) {
    return "not yet";
  }
  return wall - t < JUST_NOW_MS ? "just now" : `${formatDuration(wall - t)} ago`;
};

export function freshness(
  snap: Pick<Snapshot, "sources">,
  stream: StreamHealth | null,
  wall: number,
  loadError: string | null,
): Freshness {
  const githubAt = Date.parse(snap.sources.githubAt);
  const localAt = Date.parse(snap.sources.localAt);
  const problems: string[] = [];
  let stale = false;
  if (hasText(loadError)) {
    problems.push(`The latest board did not load: ${loadError}`);
    stale = true;
  }
  if (stream && !stream.connected) {
    problems.push("Desktop connection is reconnecting");
    stale = true;
  } else if (hasNonZeroNumber(stream?.lastHeardAt) && wall - stream.lastHeardAt > STREAM_STALE_MS) {
    problems.push(`No Desktop update for ${formatDuration(wall - stream.lastHeardAt)}`);
    stale = true;
  }
  if (hasText(snap.sources.githubError)) {
    problems.push(`GitHub refresh failing: ${snap.sources.githubError}`);
    stale ||= wall - githubAt > GITHUB_STALE_MS;
  } else if (!known(githubAt)) {
    problems.push("Waiting for the first GitHub read");
    stale = true;
  } else if (wall - githubAt > GITHUB_STALE_MS) {
    problems.push(`GitHub ${formatDuration(wall - githubAt)} behind`);
    stale = true;
  }
  if (!known(localAt)) {
    problems.push("No agent data from this device yet");
  } else if (wall - localAt > LOCAL_STALE_MS) {
    problems.push(`Agent data ${formatDuration(wall - localAt)} behind`);
  }
  return {
    stale,
    problems,
    sources: [
      ["GitHub", ago(githubAt, wall)],
      ["Agents on this device", ago(localAt, wall)],
      [
        "Desktop updates",
        stream
          ? stream.connected
            ? hasNonZeroNumber(stream.lastHeardAt)
              ? ago(stream.lastHeardAt, wall)
              : "connected"
            : "reconnecting"
          : "host-managed",
      ],
    ],
  };
}
