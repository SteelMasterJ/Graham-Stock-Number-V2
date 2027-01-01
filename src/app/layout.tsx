import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@steelmasterj/js-components-react/style.css";
import "@/styles/utilities.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Graham Stock Number — Defensive Value Analysis",
  description:
    "Calculate the Benjamin Graham Number for US stocks, compare current market price to intrinsic value, and review key fundamentals.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
