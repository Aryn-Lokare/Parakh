import type { Metadata } from "next";
import { Geist, Inter } from "next/font/google";
import localFont from "next/font/local";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const geist = Geist({
  weight: ["400", "500", "600", "800"],
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const inter = Inter({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const satoshi = localFont({
  src: "../public/fonts/Satoshi-Medium.woff2",
  weight: "500",
  style: "normal",
  variable: "--font-satoshi",
  display: "swap",
});

export const metadata: Metadata = {
  title: "parakh. | Trip the Voice",
  description:
    "Type or speak tricky Indic sentences in Hindi, Marathi, Hinglish, and Marathi-English, listen, and vote on whether the voice slipped.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${inter.variable} ${satoshi.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-paper text-ink font-body">
        <Navbar />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
