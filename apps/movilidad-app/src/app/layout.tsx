import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppPreferencesProvider } from "@/lib/preferences";

export const metadata: Metadata = {
  title: "Vekto Drive — Tu ruta exacta, al precio justo",
  description: "VEKTO MOTO (C$20/km), VEKTO AUTO (C$40/km) y VEKTO ENVÍOS en Nicaragua.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/vekto-icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Vekto Drive",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0B1120",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-NI">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-[#F8FAFC] text-[#0F172A] selection:bg-[#B4F000] selection:text-[#0B1120]">
        <AppPreferencesProvider>{children}</AppPreferencesProvider>
      </body>
    </html>
  );
}
