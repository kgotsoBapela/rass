import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";

// Display: Bricolage Grotesque (narrowed via its width axis in globals.css).
const display = Bricolage_Grotesque({
  variable: "--font-display-face",
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
});

// Body and UI text.
const body = Instrument_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "RASS-DC", template: "%s · RASS-DC" },
  description: "Group pool tracker for RASS-DC members",
  applicationName: "RASS-DC",
  appleWebApp: { capable: true, title: "RASS-DC", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1b1f38",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-ZA" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-fog text-ink">{children}</body>
    </html>
  );
}
