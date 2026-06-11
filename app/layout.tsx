import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "brikbak — LEGO set catalogue",
  description: "A browsable catalogue of all known LEGO sets, sourced from Rebrickable.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container header-inner">
            <Link href="/" className="brand">
              <span className="brand-mark" aria-hidden>🧱</span> brikbak
            </Link>
            <span className="tagline">a catalogue of all known LEGO sets</span>
          </div>
        </header>
        <main className="container">{children}</main>
        <footer className="site-footer">
          <div className="container">
            Set and theme data from{" "}
            <a href="https://rebrickable.com/downloads/" target="_blank" rel="noreferrer">
              Rebrickable
            </a>
            . brikbak is an unofficial project and is not affiliated with the LEGO Group.
          </div>
        </footer>
      </body>
    </html>
  );
}
