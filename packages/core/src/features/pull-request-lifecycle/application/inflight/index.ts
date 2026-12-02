import {
  CALIBRATED_STAGES,
  calibration,
  errorBand,
  type Sample,
} from "./upstream/src/lib/backtest.js";
import {
  buildRows,
  deploys,
  fitWindow,
  groupRows,
  runningSpan,
  status,
  summarize,
} from "./upstream/src/lib/derive.js";
import {
  buildFlow,
  estimateEnd,
  progressOf,
  remainingFor,
  typicalOf,
} from "./upstream/src/lib/flow.js";
import { timeSplit } from "./upstream/src/lib/time-split.js";

export type {
  Accuracy as InflightAccuracy,
  EvidenceCoverage as InflightEvidenceCoverage,
  AccuracyScore as InflightAccuracyScore,
  AgentCommand as InflightAgentCommand,
  ImageBuild as InflightImageBuild,
  ImageKind as InflightImageKind,
  Lane as InflightLane,
  LiveImage as InflightLiveImage,
  LocalBranch as InflightLocalBranch,
  Marker as InflightMarker,
  MarkerKind as InflightMarkerKind,
  NeedsYou as InflightNeedsYou,
  Outcome as InflightOutcome,
  Pr as InflightPullRequest,
  RefreshState as InflightRefreshState,
  RefreshStep as InflightRefreshStep,
  RefreshTrigger as InflightRefreshTrigger,
  Registry as InflightRegistry,
  Session as InflightSession,
  Snapshot as InflightSnapshot,
  Span as InflightSpan,
  StageKind as InflightStageKind,
  StageMedians as InflightStageMedians,
  Tool as InflightTool,
  WorkflowJob as InflightWorkflowJob,
} from "./upstream/src/model.js";
export type {
  Forecast as InflightForecast,
  ForecastSegment as InflightForecastSegment,
  Deploy as InflightDeploy,
  Group as InflightGroup,
  GroupBy as InflightGroupBy,
  OrderBy as InflightOrderBy,
  Row as InflightRow,
  SectionKey as InflightSectionKey,
  StackInfo as InflightStackInfo,
  Status as InflightStatus,
  StatusContext as InflightStatusContext,
  StatusKind as InflightStatusKind,
  Summary as InflightSummary,
  SummaryPr as InflightSummaryPr,
  Tone as InflightTone,
} from "./upstream/src/lib/derive.js";
export type {
  Flow as InflightFlow,
  FlowEdge as InflightFlowEdge,
  FlowNode as InflightFlowNode,
  NodeStatus as InflightNodeStatus,
  Progress as InflightProgress,
} from "./upstream/src/lib/flow.js";
export type { Sample as InflightCalibrationSample } from "./upstream/src/lib/backtest.js";
export type {
  TimeSplit as InflightTimeSplit,
  Bucket as InflightTimeBucket,
} from "./upstream/src/lib/time-split.js";
export {
  CALIBRATED_STAGES,
  calibration,
  errorBand,
  buildRows as buildInflightRows,
  deploys as inflightDeploys,
  fitWindow as fitInflightWindow,
  groupRows as groupInflightRows,
  runningSpan as inflightRunningSpan,
  status as inflightStatus,
  summarize as summarizeInflightRows,
  buildFlow as buildInflightFlow,
  estimateEnd as estimateInflightEnd,
  progressOf as inflightProgressOf,
  remainingFor as inflightRemainingFor,
  typicalOf as inflightTypicalOf,
  timeSplit as inflightTimeSplit,
};

export interface InflightStageCalibration {
  readonly factor: number;
  readonly sampleCount: number;
  readonly errorBandSeconds: number | null;
  readonly confidence: "uncalibrated" | "low-sample" | "calibrated";
}

/**
 * Retains upstream fallback math while preventing an empty error-band sample
 * from being presented as a measured zero-second error.
 */
export function inflightCalibrationEvidence(
  samples: readonly Sample[],
): Readonly<Record<"checks" | "queue", InflightStageCalibration>> {
  const values = [...samples];
  const factors = calibration(values);
  const bands = errorBand(values, factors);
  return Object.fromEntries(
    CALIBRATED_STAGES.map((kind) => {
      const count = values.filter(
        (sample) => sample.kind === kind && sample.estimated - sample.at > 60_000,
      ).length;
      return [
        kind,
        {
          factor: factors[kind],
          sampleCount: count,
          errorBandSeconds: count > 0 ? bands[kind] : null,
          confidence: count === 0 ? "uncalibrated" : count < 10 ? "low-sample" : "calibrated",
        },
      ];
    }),
  ) as Readonly<Record<"checks" | "queue", InflightStageCalibration>>;
}

/** Original public Inflight names retained for the React presentation package. */
export {
  GROUP_LABEL,
  ORDER_LABEL,
  failedLanes,
  lastSpanOf,
  shortJob,
  buildRows,
  deploys,
  fitWindow,
  groupRows,
  runningSpan,
  status,
  summarize,
} from "./upstream/src/lib/derive.js";
export type {
  Deploy,
  Forecast,
  ForecastSegment,
  Group,
  GroupBy,
  OrderBy,
  Row,
  SectionKey,
  StackInfo,
  Status,
  StatusContext,
  StatusKind,
  Summary,
  SummaryPr,
  Tone,
} from "./upstream/src/lib/derive.js";
export {
  buildFlow,
  estimateEnd,
  progressOf,
  remainingFor,
  typicalOf,
} from "./upstream/src/lib/flow.js";
export type {
  Estimate,
  Flow,
  FlowEdge,
  FlowNode,
  NodeStatus,
  Progress,
} from "./upstream/src/lib/flow.js";
export { TOOL_NAME, agentOnBranch, leadSession, workingOn } from "./upstream/src/lib/tools.js";
export { BACKTEST_CUTS } from "./upstream/src/lib/backtest.js";
export {
  BUCKET_FILL,
  BUCKET_LABEL,
  BUCKET_SHORT,
  SPLIT_WINDOW_MS,
  timeSplit,
} from "./upstream/src/lib/time-split.js";
export type { Bucket, TimeSplit } from "./upstream/src/lib/time-split.js";

export { projectRepositoryBoardToInflight } from "./repository-board-projection.js";
export { expireProductionObservation } from "./production-projection.js";
export { repositoryBoardProductionCommit } from "./shipping-evidence.js";

/** Stable run selection across refreshes. Legacy fixtures use a composite key; ambiguous keys are never opened. */
export function inflightSpanKey(span: import("./upstream/src/model.js").Span): string {
  return span.id === undefined
    ? JSON.stringify(["legacy", span.kind, span.start, span.url ?? null, span.label])
    : JSON.stringify(["source", span.id]);
}

export function findInflightSpan(
  spans: readonly import("./upstream/src/model.js").Span[],
  key: string,
): import("./upstream/src/model.js").Span | undefined {
  const matches = spans.filter((span) => inflightSpanKey(span) === key);
  return matches.length === 1 ? matches[0] : undefined;
}

export {
  SECTION_MEANING,
  SUMMARY_MEANING,
  statusMeaning,
  waitingOn,
  STAGE_PHRASE,
  prStateLabel,
  agentAbsence,
} from "./upstream/src/lib/explain.js";

export { comparableJobHistory, historyForSpan } from "./upstream/src/lib/history.js";
export { samples as inflightBacktestSamples } from "./upstream/src/lib/backtest.js";
export type {
  ForecastCalibration as InflightForecastCalibration,
  StageHistoryCohort as InflightStageHistoryCohort,
  StageHistoryEvidence as InflightStageHistoryEvidence,
} from "./upstream/src/lib/history-evidence.js";

export {
  emptyLog as emptyInflightEstimateLog,
  track as trackInflightAccuracy,
} from "./upstream/collector/accuracy.js";
export { parseLog as parseInflightEstimateLog } from "./upstream/collector/accuracy-log.js";
export {
  ACCURACY_ALGORITHM as INFLIGHT_ACCURACY_ALGORITHM,
  GITHUB_STALE_MS as INFLIGHT_GITHUB_STALE_MS,
  RECORD_EVERY_MS as INFLIGHT_RECORD_EVERY_MS,
} from "./upstream/collector/accuracy-types.js";
export type {
  AccuracyGeneration as InflightAccuracyGeneration,
  DisplayedProjection as InflightDisplayedProjection,
  AccuracyFrame as InflightAccuracyFrame,
  Estimate as InflightEstimate,
  EstimateLog as InflightEstimateLog,
} from "./upstream/collector/accuracy-types.js";
