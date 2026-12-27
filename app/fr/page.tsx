import type { Metadata } from "next";

import { Stage } from "@/components/stage";
import { CreateSecret } from "@/features/create-secret/CreateSecret";

export const metadata: Metadata = {
  description:
    "Envoyez un message qui s’efface après lecture. Gratuit et sans compte.",
  alternates: { canonical: "/fr", languages: { en: "/", fr: "/fr" } },
};

export default function Page() {
  return (
    <Stage lang="fr">
      <CreateSecret />
    </Stage>
  );
}
