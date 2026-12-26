import type { Metadata } from "next";
import { Jost } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const jost = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-jost" });

export const metadata: Metadata = {
  title: "Atelier Fit · Virtual Try-On Studio",
  description: "Combine a photo of a person with a photo of a garment and see the finished look.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // CSP nonces need every page rendered per request
  return (
    <html lang="en" className={jost.variable}>
      <body>{children}</body>
    </html>
  );
}
