import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jai PDF Tools — Simple PDF tools, right in your browser",
  description: "Merge, split, compress, rotate, organize and edit PDF files privately in your browser.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}