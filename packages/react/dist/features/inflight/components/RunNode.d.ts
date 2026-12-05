import type { FlowNode } from "../lib/flow.js";
interface NodeProps {
    n: FlowNode;
    now: number;
    x: number;
    y: number;
    upstreamFailed: string[];
    dim: boolean;
    onFocus: (id: string | null) => void;
}
export declare const RunNode: import("react").MemoExoticComponent<({ n, now, x, y, upstreamFailed, dim, onFocus, }: NodeProps) => import("react").JSX.Element>;
export {};
//# sourceMappingURL=RunNode.d.ts.map