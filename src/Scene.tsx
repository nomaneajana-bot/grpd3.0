import { memo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import type { Cover } from "@/shared/types";

import { scene } from "./art";

export type SceneProps = {
  kind: Cover;
  height: number;
  /** Height the picture is drawn at, when it is shown smaller */
  drawn?: number;
  runners?: number;
  /** The runners arrive once, when the picture first shows (web only) */
  arrive?: boolean;
  lift?: number;
};

export const Scene = memo(function Scene({ kind, height, drawn = height, runners, lift }: SceneProps) {
  return (
    <View style={{ height, width: "100%" }} aria-hidden>
      <SvgXml
        xml={scene(kind, drawn, runners, false, lift)}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMax slice"
      />
    </View>
  );
});
