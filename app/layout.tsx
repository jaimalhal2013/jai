import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDFly — Edit PDF Online · Free & Fast",
  description: "Merge, split, optimize, rotate, organize and edit PDF files privately in your browser on desktop and mobile.",
  applicationName: "PDFly",
  manifest: "/jai/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "PDFly" },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#249b59"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
