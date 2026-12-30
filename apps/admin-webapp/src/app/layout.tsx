import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VEKTO ADMIN — Centro de Control Nicaragua",
  description: "Panel Administrativo Independiente 100% Personalizable para Vekto Drive Nicaragua",
  icons: {
    icon: [
      { url: "/vekto-icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1120",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-NI" className={`${plusJakarta.variable} ${inter.variable}`}>
      <body className="font-sans antialiased bg-[#0B1120] text-[#F8FAFC] selection:bg-[#B4F000] selection:text-[#0B1120]">
        {children}
      </body>
    </html>
  );
}
