import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Personal Master AI Worker · Exness MT5 24/7 Command Vault",
  description:
    "Strict Owner-Only 24/7 AI Market Brain & Exness MT5 Demo Trading Command Center",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#05070B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#05070B] text-slate-100 selection:bg-amber-400/25 selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
