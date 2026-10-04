import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: {
    default: "TradeGin — Learn. Trade. Win.",
    template: "%s — TradeGin",
  },
  description:
    "TradeGin is India's premium trading education platform. Master technical analysis, options trading, price action, and trading psychology with expert eBooks and courses.",
  keywords: [
    "trading education",
    "trading ebooks india",
    "stock market course",
    "options trading",
    "technical analysis",
    "price action trading",
    "trading psychology",
    "trading courses india",
  ],
  authors: [{ name: "TradeGin" }],
  creator: "TradeGin",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "TradeGin",
    title: "TradeGin — Learn. Trade. Win.",
    description:
      "India's premium trading education platform. Master technical analysis, options trading, price action, and trading psychology.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "TradeGin — Learn. Trade. Win.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TradeGin — Learn. Trade. Win.",
    description: "India's premium trading education platform.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

import { Providers } from "@/components/providers/Providers";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
