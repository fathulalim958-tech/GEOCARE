import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GEOCARE: Intelijen Bahaya Geologi & Respons Komunitas",
  description:
    "Pusat pemantauan bahaya gunung api, gempa bumi, gerakan tanah, edukasi mitigasi kontekstual, dan laporan relawan berbasis data MAGMA Indonesia (PVMBG).",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1120",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-[100dvh] bg-tactical-canvas font-sans text-sm text-tactical-ink antialiased">
        {children}
      </body>
    </html>
  );
}
