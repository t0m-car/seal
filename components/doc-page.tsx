"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";

// Reference pages (API, security): plain reading layout, English only.
export function DocPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <header className="container-page flex h-[68px] items-center justify-between md:h-[84px]">
        {/* A real request, so that the Worker picks the language. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/"
          className="flex h-11 items-center gap-2 text-base font-medium"
        >
          <ArrowLeft className="size-5" />
          Back
        </a>
        <div className="controls">
          <ThemeToggle label="Switch between light and dark" />
        </div>
      </header>
      <main className="doc mx-auto w-full max-w-[768px] px-5 pb-20 md:px-6">
        <h1>{title}</h1>
        <p className="doc-lead">{lead}</p>
        {children}
      </main>
    </>
  );
}
