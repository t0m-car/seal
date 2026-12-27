import type { Metadata } from "next";

import { Stage } from "@/components/stage";
import { CreateSecret } from "@/features/create-secret/CreateSecret";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { en: "/", fr: "/fr" } },
};

export default function Page() {
  return (
    <Stage lang="en">
      <CreateSecret />
    </Stage>
  );
}
