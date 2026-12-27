import type { Metadata } from "next";

import { Stage } from "@/components/stage";
import { RevealSecret } from "@/features/reveal-secret/RevealSecret";

export const metadata: Metadata = {
  description: "Vous avez reçu un message.",
  robots: { index: false },
};

export default function Page() {
  return (
    <Stage lang="fr">
      <RevealSecret />
    </Stage>
  );
}
