import assert from "node:assert/strict";
import { test } from "node:test";
import { isForecastVisible } from "../../../src/features/inflight/lib/board-observation.js";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

type ObservedStyle = Pick<
  CSSStyleDeclaration,
  "overflowX" | "overflowY" | "visibility" | "opacity" | "display"
>;

function fixture() {
  const styles = new WeakMap<HTMLElement, ObservedStyle>();
  const ownerDocument = {
    defaultView: {
      innerWidth: 800,
      innerHeight: 600,
      getComputedStyle: (element: HTMLElement) => styles.get(element),
    },
  };
  const element = (
    box: Box,
    options: {
      parent?: HTMLElement;
      style?: Partial<ObservedStyle>;
      clientTop?: number;
      clientLeft?: number;
      clientWidth?: number;
      clientHeight?: number;
      offsetWidth?: number;
      offsetHeight?: number;
      hidden?: boolean;
      laidOut?: boolean;
    } = {},
  ): HTMLElement => {
    const node = {
      ownerDocument,
      parentElement: options.parent ?? null,
      getClientRects: () => ({ length: options.laidOut === false ? 0 : 1 }),
      getBoundingClientRect: () => ({
        ...box,
        right: box.left + box.width,
        bottom: box.top + box.height,
      }),
      closest: () => (options.hidden === true ? {} : null),
      clientLeft: options.clientLeft ?? 0,
      clientTop: options.clientTop ?? 0,
      clientWidth: options.clientWidth ?? box.width,
      clientHeight: options.clientHeight ?? box.height,
      offsetWidth: options.offsetWidth ?? box.width,
      offsetHeight: options.offsetHeight ?? box.height,
    } as unknown as HTMLElement;
    styles.set(node, {
      overflowX: "visible",
      overflowY: "visible",
      visibility: "visible",
      opacity: "1",
      display: "block",
      ...options.style,
    });
    return node;
  };
  return { element };
}

await test("a forecast inside its scroller is not displayed after the board leaves the window", () => {
  const { element } = fixture();
  const scroller = element(
    { left: 0, top: -500, width: 700, height: 400 },
    { style: { overflowY: "auto" } },
  );
  assert.equal(
    isForecastVisible(
      element({ left: 20, top: -300, width: 600, height: 40 }, { parent: scroller }),
    ),
    false,
  );
  assert.equal(isForecastVisible(element({ left: 820, top: 100, width: 100, height: 40 })), false);
  assert.equal(isForecastVisible(element({ left: 20, top: 580, width: 600, height: 40 })), true);
});

await test("an outer scrolling page clips a row even when its own scroller and window contain it", () => {
  const { element } = fixture();
  const page = element(
    { left: 0, top: 100, width: 700, height: 300 },
    { style: { overflowY: "auto" } },
  );
  const scroller = element(
    { left: 0, top: -200, width: 700, height: 800 },
    { parent: page, style: { overflowY: "scroll" } },
  );
  assert.equal(
    isForecastVisible(element({ left: 20, top: 50, width: 600, height: 40 }, { parent: scroller })),
    false,
  );
  assert.equal(
    isForecastVisible(
      element({ left: 20, top: 380, width: 600, height: 40 }, { parent: scroller }),
    ),
    true,
  );
});

await test("only the axes clipped by an ancestor restrict a visible forecast", () => {
  const { element } = fixture();
  for (const overflowX of ["hidden", "clip", "auto", "scroll", "overlay"]) {
    const parent = element(
      { left: 100, top: 100, width: 300, height: 100 },
      { style: { overflowX } },
    );
    assert.equal(
      isForecastVisible(element({ left: 50, top: 120, width: 40, height: 40 }, { parent })),
      false,
    );
    assert.equal(
      isForecastVisible(element({ left: 120, top: 50, width: 40, height: 40 }, { parent })),
      true,
    );
  }
  const parent = element({ left: 100, top: 100, width: 300, height: 100 });
  assert.equal(
    isForecastVisible(element({ left: 50, top: 120, width: 40, height: 40 }, { parent })),
    true,
  );
});

await test("clipping uses the client area rather than the border or scrollbar, including scale", () => {
  const { element } = fixture();
  const parent = element(
    { left: 100, top: 100, width: 200, height: 200 },
    {
      style: { overflowX: "hidden", overflowY: "hidden" },
      clientLeft: 10,
      clientTop: 10,
      clientWidth: 70,
      clientHeight: 80,
      offsetWidth: 100,
      offsetHeight: 100,
    },
  );
  assert.equal(
    isForecastVisible(element({ left: 105, top: 130, width: 10, height: 40 }, { parent })),
    false,
  );
  assert.equal(
    isForecastVisible(element({ left: 270, top: 130, width: 10, height: 40 }, { parent })),
    false,
  );
  assert.equal(
    isForecastVisible(element({ left: 125, top: 115, width: 20, height: 20 }, { parent })),
    true,
  );
});

await test("hidden, unlaid-out and zero-area rows cannot acknowledge a displayed forecast", () => {
  const { element } = fixture();
  const box = { left: 100, top: 100, width: 300, height: 40 };
  assert.equal(isForecastVisible(element(box, { hidden: true })), false);
  assert.equal(isForecastVisible(element(box, { laidOut: false })), false);
  assert.equal(isForecastVisible(element({ ...box, width: 0 })), false);
  assert.equal(isForecastVisible(element({ ...box, height: 0 })), false);
  assert.equal(isForecastVisible(element(box, { style: { visibility: "hidden" } })), false);
  const parent = element(box, { style: { opacity: "0" } });
  assert.equal(isForecastVisible(element(box, { parent })), false);
});
