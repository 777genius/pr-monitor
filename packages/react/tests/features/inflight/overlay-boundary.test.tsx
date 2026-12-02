import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { UNSAFE_PortalProvider } from "react-aria/PortalProvider";
import { useBoardOverlayBoundary } from "../../../src/features/inflight/lib/context.js";

await test("overlay collision bounds use their existing portal identity without accessing the DOM during SSR", () => {
  // Opaque element identities: this test does not simulate browser positioning.
  const first = {} as HTMLElement;
  const second = {} as HTMLElement;
  const seen: Array<{ boundaryElement?: HTMLElement }> = [];
  function Witness() {
    seen.push(useBoardOverlayBoundary());
    return <span>overlay</span>;
  }
  const markup = renderToStaticMarkup(
    <>
      <Witness />
      <UNSAFE_PortalProvider getContainer={() => first}>
        <Witness />
        <UNSAFE_PortalProvider getContainer={() => second}>
          <Witness />
        </UNSAFE_PortalProvider>
        <UNSAFE_PortalProvider getContainer={null}>
          <Witness />
        </UNSAFE_PortalProvider>
      </UNSAFE_PortalProvider>
      <UNSAFE_PortalProvider getContainer={() => null}>
        <Witness />
      </UNSAFE_PortalProvider>
    </>,
  );
  assert.equal(markup, "<span>overlay</span>".repeat(5));
  assert.deepEqual(seen, [{}, { boundaryElement: first }, { boundaryElement: second }, {}, {}]);
  assert.equal(seen[1]?.boundaryElement, first);
  assert.equal(seen[2]?.boundaryElement, second);
});
