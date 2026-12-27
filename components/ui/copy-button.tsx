"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";

export function useCopy(text: string) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return { status, copy };
}

export function CopyButton({
  status,
  copy,
  label,
}: ReturnType<typeof useCopy> & { label: string }) {
  const { t } = useLang();
  return (
    <>
      <Button onClick={copy}>
        {status === "copied" ? (
          <Check className="size-5" />
        ) : (
          <Copy className="size-5" />
        )}
        <span aria-live="polite">{status === "copied" ? t.copied : label}</span>
      </Button>
      {status === "failed" && (
        <p className="field-error" role="alert">
          {t.copyFailed}
        </p>
      )}
    </>
  );
}
