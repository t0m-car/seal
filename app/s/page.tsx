import type { Metadata } from "next";

import { Stage } from "@/components/stage";
import { RevealSecret } from "@/features/reveal-secret/RevealSecret";

export const metadata: Metadata = {
  description: "Someone sent you a message.",
  robots: { index: false },
};

export default function Page() {
  return (
    <Stage lang="en">
      <RevealSecret />
    </Stage>
  );
}
