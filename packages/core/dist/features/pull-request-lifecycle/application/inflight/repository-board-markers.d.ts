import type { RepositoryBoardPullRequest, RepositoryBoardSnapshot } from "../models/repository-board.js";
import type { Marker as InflightMarker } from "./upstream/src/model.js";
export interface LocalMarker extends InflightMarker {
    id: string;
}
export declare function localMarkers(pr: RepositoryBoardPullRequest, board: RepositoryBoardSnapshot): LocalMarker[];
//# sourceMappingURL=repository-board-markers.d.ts.map