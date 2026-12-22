import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fotu",
});

export const metadata: Metadata = {
  title: "Fotu — Find yourself.",
  description: "Encontre as suas fotografias de eventos em segundos.",
  icons: { icon: "/brand/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-PT">
      <body className={manrope.variable}>{children}</body>
    </html>
  );
}
