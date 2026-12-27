import type { ComponentProps } from "react";

// The one main action of a screen. Anything else is a TextButton or HomeLink.
export function Button({
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return <button type={type} className="btn" {...props} />;
}

export function TextButton(props: ComponentProps<"button">) {
  return <button type="button" className="text-link" {...props} />;
}

// A plain <a>, not next/link: the Worker picks the language of the home page on
// a real request, while client navigation would always load the English one.
export function HomeLink({ children }: { children: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a href="/" className="text-link">
      {children}
    </a>
  );
}
