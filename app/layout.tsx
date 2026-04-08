import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Design Skills Generator",
  description: "Extract a SKILL.md from any design screenshot",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
