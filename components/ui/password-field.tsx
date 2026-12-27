"use client";

import { useState, type ComponentProps } from "react";

import { useLang } from "@/components/lang";

export function PasswordField({
  hideLabel = false,
  error,
  ...props
}: { hideLabel?: boolean; error?: string } & ComponentProps<"input">) {
  const { t } = useLang();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor="password" className={hideLabel ? "sr-only" : undefined}>
        {t.password}
      </label>
      <div className="relative">
        <input
          id="password"
          className="field pr-28"
          type={visible ? "text" : "password"}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "password-error" : undefined}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0.5 right-0.5 px-3.5 text-[15px] font-semibold"
        >
          {visible ? t.hide : t.show}
        </button>
      </div>
      {error && (
        <p id="password-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
