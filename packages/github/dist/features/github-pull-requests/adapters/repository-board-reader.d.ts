import type { RepositoryBoardReader } from "@pr-monitor/core";
import type { GitHubReaderOptions } from "./transport.js";
/** Complete open inventory plus bounded recently updated closed/merged history. */
export declare function createRepositoryBoardReader(options: GitHubReaderOptions): RepositoryBoardReader;
/** Internal composition entrypoint for the REST/GraphQL shared grant coordinator. */
export declare function createRepositoryBoardReaderFromSources(options: GitHubReaderOptions): RepositoryBoardReader;
//# sourceMappingURL=repository-board-reader.d.ts.map