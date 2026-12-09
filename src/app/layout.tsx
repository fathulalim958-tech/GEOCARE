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
  themeColor: "#090D16",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-[100dvh] bg-tactical-canvas text-tactical-ink antialiased">
        {children}
      </body>
    </html>
  );
}
