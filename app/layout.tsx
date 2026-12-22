import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fotu — Find yourself.",
  description: "Encontre as suas fotografias de eventos em segundos.",
  icons: { icon: "/brand/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-PT">
      <body>{children}</body>
    </html>
  );
}
