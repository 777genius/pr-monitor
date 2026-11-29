/** A credential-owning host implements this read-only port. No URL or method comes from UI input. */
export interface GitHubRequest {
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
}

export interface GitHubResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export type GitHubTransport = (request: GitHubRequest) => Promise<GitHubResponse>;

export interface GitHubReaderOptions {
  readonly transport: GitHubTransport;
  readonly now?: () => string;
  /** Bounded pagination per source; omitted pages are reported as partial. Default 3, maximum 10. */
  readonly maxPages?: number;
  /** Maximum workflow runs whose attempts/jobs are expanded. Default 4, maximum 10. */
  readonly maxRuns?: number;
  /** Most recent attempts per run, including current. Default 2, maximum 3. */
  readonly maxAttempts?: number;
}
