import { createElement, memo } from "react";

import { scene } from "./art";
import type { SceneProps } from "./Scene";

// The drawing holds no text from people, only shapes from art.ts.
export const Scene = memo(function Scene({ kind, height, drawn = height, runners, arrive, lift }: SceneProps) {
  return createElement("div", {
    className: "scene",
    "aria-hidden": true,
    style: { height, width: "100%" },
    dangerouslySetInnerHTML: { __html: scene(kind, drawn, runners, arrive, lift) },
  });
});
