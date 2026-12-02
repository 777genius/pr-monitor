import type { Row, SectionKey, StatusKind, Tone } from "./derive-types.js";
export declare const SECTION_OF: Record<StatusKind, SectionKey>;
export declare const SECTIONS: Array<{
    key: SectionKey;
    title: string;
    tone: Tone;
    icon: StatusKind;
    history: boolean;
}>;
export declare const sectionOf: (r: Row) => SectionKey;
export declare const waitStart: (r: Row) => number;
export declare const SORT: Record<SectionKey, (a: Row, b: Row) => number>;
export declare function sectionSummary(key: SectionKey, rows: Row[], now: number): string | null;
//# sourceMappingURL=sections.d.ts.map