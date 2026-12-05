import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AppToaster } from "@/components/AppToaster";
import { MonitoringBootstrap } from "@/components/MonitoringBootstrap";
import { StaleDeployBanner } from "@/components/StaleDeployBanner";
import { MobileDeepLinkHandler } from "@/components/mobile/MobileDeepLinkHandler";
import { MobilePushPermissionGate } from "@/components/mobile/MobilePushPermissionGate";
import packageJson from "../../package.json";
import NextTopLoader from "nextjs-toploader";
import { getMetadataBase } from "@/lib/site-url";

/** Necessário para env(safe-area-inset-*) no Capacitor/Android (edge-to-edge). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = getMetadataBase();

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "KLIEEN — agenda, confirmações e página do consultório",
    template: "%s — KLIEEN",
  },
  description:
    "Klieen by ConectaKS. Agenda, WhatsApp, prontuário e página do consultório para quem hospeda a própria instância.",
  applicationName: "KLIEEN",
  authors: [{ name: "ConectaKS" }],
  creator: "ConectaKS",
  publisher: "ConectaKS",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: siteUrl,
    siteName: "KLIEEN",
    title: "KLIEEN — agenda, confirmações e página do consultório",
    description:
      "Klieen by ConectaKS. Agenda, WhatsApp, prontuário e página do consultório para quem hospeda a própria instância.",
  },
  twitter: {
    card: "summary_large_image",
    title: "KLIEEN — agenda, confirmações e página do consultório",
    description:
      "Klieen by ConectaKS. Agenda, WhatsApp, prontuário e página do consultório para quem hospeda a própria instância.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${manrope.variable} ${geistMono.variable} antialiased`}
      >
        <NextTopLoader color="#005061" showSpinner={false} zIndex={35} />
        <ThemeProvider>
          {children}
          <MobileDeepLinkHandler />
          <MobilePushPermissionGate />
          <StaleDeployBanner initialBuildDate={packageJson.version_build_date} />
          <AppToaster />
          <MonitoringBootstrap />
        </ThemeProvider>
      </body>
    </html>
  );
}
