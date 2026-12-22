import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "./globals.css";
import { RegisterSW } from "@/components/pwa/register-sw";
import { AppProviders } from "@/components/providers/session";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: { default: "SERIA – Każda seria się liczy", template: "%s · SERIA" },
  description: "Planuj treningi siłowe, zapisuj serie i obserwuj postępy – także bez internetu.",
  applicationName: "SERIA",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SERIA", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0e1012",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>
        <a
          href="#tresc"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:bg-lime focus:text-lime-ink focus:px-4 focus:py-2 focus:rounded-lg"
        >
          Przejdź do treści
        </a>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
        <RegisterSW />
      </body>
    </html>
  );
}
