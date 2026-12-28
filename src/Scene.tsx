import { memo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import { scene, type SceneKind } from "./art";

export type SceneProps = {
  kind: SceneKind;
  height: number;
  runners?: number;
  /** The runners arrive once, when the picture first shows (web only) */
  arrive?: boolean;
  lift?: number;
};

export const Scene = memo(function Scene({ kind, height, runners, lift }: SceneProps) {
  return (
    <View style={{ height, width: "100%" }} aria-hidden>
      <SvgXml
        xml={scene(kind, height, runners, false, lift)}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMax slice"
      />
    </View>
  );
});
