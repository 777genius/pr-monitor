import { Tooltip } from "@heroui/react";
import { type ComponentProps, type ReactNode } from "react";
type TriggerProps = Omit<ComponentProps<typeof Tooltip.Trigger>, "children">;
/** A HeroUI tooltip whose trigger is the element itself, so absolutely placed marks keep their position. */
export declare function Hint({ content, children, disabled, ...trigger }: TriggerProps & {
    content: ReactNode;
    children?: ReactNode;
    disabled?: boolean;
}): import("react").JSX.Element;
/** Single-line text that reveals its full content on pointer or keyboard focus when cut. */
export declare function Truncate({ text, className }: {
    text: string;
    className?: string;
}): import("react").JSX.Element;
/** Text with every "#1234" turned into a link to that PR. */
export declare function Linked({ text }: {
    text: string;
}): import("react").JSX.Element;
/** Every PR number on the board opens that PR on GitHub. */
export declare function PrLink({ n, className }: {
    n: number;
    className?: string;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=Text.d.ts.map