import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { platform, type Platform, type Rect } from "@floating-ui/dom";
import {
  type BoardTooltipPosition,
  computeBoardTooltipLayout,
} from "../../../src/features/inflight/lib/board-tooltip-layout.js";

type ParentStyle = Pick<
  CSSStyleDeclaration,
  "height" | "boxSizing" | "paddingTop" | "paddingBottom" | "borderTopWidth" | "borderBottomWidth"
>;

interface Geometry {
  reference: Rect;
  width: number;
  height: number;
  boundary?: Rect;
  parentHeight?: number;
  parentStyle?: ParentStyle;
  scrollbarHeight?: number;
  viewportParent?: boolean;
  widthCap?: number;
}

function extent(natural: number, cap: string) {
  return cap === "" ? natural : Math.min(natural, Number.parseFloat(cap));
}

function surface(geometry: Geometry) {
  const style = {
    maxWidth: "",
    maxHeight: "",
    removeProperty(name: string) {
      if (name === "max-width") {
        style.maxWidth = "";
      }
      if (name === "max-height") {
        style.maxHeight = "";
      }
    },
  };
  return {
    style,
    ownerDocument: {
      documentElement: { clientHeight: geometry.parentHeight ?? 788 },
      defaultView: {
        getComputedStyle: () =>
          geometry.parentStyle ?? {
            height: `${geometry.parentHeight ?? 788}px`,
            boxSizing: "border-box",
            paddingTop: "0px",
            paddingBottom: "0px",
            borderTopWidth: "0px",
            borderBottomWidth: "0px",
          },
      },
    },
    get offsetWidth() {
      return Math.round(extent(geometry.width, style.maxWidth));
    },
    get offsetHeight() {
      return Math.round(extent(geometry.height, style.maxHeight));
    },
    get clientWidth() {
      return this.offsetWidth;
    },
    get clientHeight() {
      return this.offsetHeight;
    },
    get scrollWidth() {
      return Math.round(geometry.width);
    },
    get scrollHeight() {
      return Math.round(geometry.height);
    },
    get renderedHeight() {
      return extent(geometry.height, style.maxHeight);
    },
  };
}

function fixture(t: TestContext, geometry: Geometry) {
  const measured = surface(geometry);
  const overlay = measured as unknown as HTMLDivElement;
  const target = {} as Element;
  const boundary = {} as Element;
  const viewport = {};
  const offsetParent =
    geometry.viewportParent === true
      ? viewport
      : {
          clientHeight: Math.round(geometry.parentHeight ?? 788) - (geometry.scrollbarHeight ?? 0),
        };
  t.mock.method(platform, "getOffsetParent", () => offsetParent);
  t.mock.method(platform, "isElement", (element: unknown) => element !== viewport);
  t.mock.method(platform, "getScale", () => ({ x: 1, y: 1 }));
  t.mock.method(platform, "isRTL", () => false);
  t.mock.method(platform, "getElementRects", async function (this: Platform) {
    const dimensions = await this.getDimensions(overlay);
    return { reference: geometry.reference, floating: { x: 0, y: 0, ...dimensions } };
  });
  t.mock.method(platform, "getClippingRect", (args: Parameters<Platform["getClippingRect"]>[0]) => {
    assert.deepEqual(args.boundary, [boundary]);
    return geometry.boundary ?? { x: 0, y: 0, width: 1200, height: 788 };
  });
  t.mock.method(
    platform,
    "convertOffsetParentRelativeRectToViewportRelativeRect",
    ({ rect }: Parameters<Platform["convertOffsetParentRelativeRectToViewportRelativeRect"]>[0]) =>
      rect,
  );
  return {
    measured,
    layout: () =>
      computeBoardTooltipLayout(
        target,
        overlay,
        { boundary: [boundary], widthCap: geometry.widthCap ?? 576 },
        () => true,
      ),
    renderedTop: (position: BoardTooltipPosition) =>
      position.top ??
      (geometry.parentHeight ?? 788) -
        (geometry.scrollbarHeight ?? 0) -
        (position.bottom ?? 0) -
        measured.renderedHeight,
  };
}

await test("artifact 26 keeps the original floored bottom edge with a fractional tooltip height", async (t) => {
  const f = fixture(t, {
    reference: { x: 300, y: 409.25, width: 180, height: 18 },
    width: 240,
    height: 88.5,
    parentHeight: 788,
  });
  const position = await f.layout();
  assert.equal(position.placement, "top");
  assert.equal(position.top, undefined);
  assert.equal(position.bottom, 381);
  assert.equal(f.renderedTop(position), 318.5);
  assert.equal(position.overflow, "visible");
});

await test("artifact 05 centers on integer layout width without rounding the cross-axis coordinate", async (t) => {
  const f = fixture(t, {
    reference: { x: 400.25, y: 300, width: 120.5, height: 18 },
    width: 373.71875,
    height: 88.5,
  });
  const position = await f.layout();
  assert.equal(f.measured.offsetWidth, 374);
  assert.equal(position.x, 273.5);
  const fractionalWidthCenter = 400.25 + (120.5 - 373.71875) / 2;
  assert.equal(position.x - fractionalWidthCenter, -0.140625);
  assert.equal(position.anchor, "187px 89px");
});

await test("a trigger near the upper boundary still flips below and floors its top edge", async (t) => {
  const f = fixture(t, {
    reference: { x: 200.25, y: 20.25, width: 100.5, height: 18.5 },
    width: 240,
    height: 88.5,
    boundary: { x: 0, y: 0, width: 800, height: 600 },
  });
  const position = await f.layout();
  assert.equal(position.placement, "bottom");
  assert.equal(position.top, 41);
  assert.equal(position.bottom, undefined);
  assert.equal(position.anchor, "120px 0px");
  assert.equal(position.overflow, "visible");
});

await test("horizontal collision shifting retains the board padding and trigger anchor", async (t) => {
  const f = fixture(t, {
    reference: { x: 770.25, y: 300, width: 20.5, height: 18 },
    width: 373.71875,
    height: 88.5,
    boundary: { x: 0, y: 0, width: 800, height: 600 },
  });
  const position = await f.layout();
  assert.equal(position.x, 414);
  assert.equal(position.x + f.measured.offsetWidth, 788);
  assert.equal(position.anchor, "366.5px 89px");
});

await test("collision sizing caps an oversized surface and scrolls only its actual overflow", async (t) => {
  const f = fixture(t, {
    reference: { x: 200, y: 250.25, width: 100, height: 20.5 },
    width: 2000,
    height: 900,
    boundary: { x: 0, y: 0, width: 500, height: 400 },
    parentHeight: 400,
    widthCap: 280,
  });
  const position = await f.layout();
  assert.equal(position.placement, "top");
  assert.equal(f.measured.style.maxWidth, "280px");
  assert.equal(f.measured.style.maxHeight, "235.25px");
  assert.equal(position.overflow, "auto");
  assert.ok(position.x >= 12 && position.x + f.measured.offsetWidth <= 488);
  assert.ok(f.renderedTop(position) >= 12);
  assert.ok(f.renderedTop(position) + f.measured.renderedHeight <= 388);
});

await test("a static document portal uses the initial containing block height", async (t) => {
  const f = fixture(t, {
    reference: { x: 300, y: 409.25, width: 180, height: 18 },
    width: 240,
    height: 88.5,
    parentHeight: 788,
    viewportParent: true,
  });
  const position = await f.layout();
  assert.equal(position.bottom, 381);
  assert.equal(f.renderedTop(position), 318.5);
});

for (const boxSizing of ["border-box", "content-box"]) {
  await test(`a fractional ${boxSizing} parent excludes borders without rounding its padding box`, async (t) => {
    const f = fixture(t, {
      reference: { x: 300, y: 120.875, width: 180, height: 18 },
      width: 240,
      height: 88.5,
      parentHeight: 197.75,
      parentStyle: {
        boxSizing,
        height: boxSizing === "border-box" ? "202.75px" : "183.75px",
        borderTopWidth: "2.5px",
        borderBottomWidth: "2.5px",
        paddingTop: "7px",
        paddingBottom: "7px",
      },
    });
    const position = await f.layout();
    assert.equal(position.bottom, 79);
    assert.equal(f.renderedTop(position), 30.25);
  });
}

await test("a fractional parent retains the native scrollbar exclusion", async (t) => {
  const f = fixture(t, {
    reference: { x: 300, y: 120.875, width: 180, height: 18 },
    width: 240,
    height: 88.5,
    parentHeight: 197.75,
    scrollbarHeight: 15,
  });
  const position = await f.layout();
  assert.equal(position.bottom, 64);
  assert.equal(f.renderedTop(position), 30.25);
});
