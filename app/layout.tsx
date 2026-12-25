import type { Metadata } from "next";
import { Instrument_Serif } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Parakh. — Blind Voice Evaluation for Sarvam",
  description:
    "Run tricky Indic and code-mixed sentences through Sarvam voices, flag mismatches with Saaras, and confirm failures via blind human voting.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${instrumentSerif.variable} h-full`}>
      <head>
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500&display=swap"
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#FAF7F2] text-[#1A1A1E]">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
