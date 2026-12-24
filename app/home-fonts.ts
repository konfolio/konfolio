import { Bricolage_Grotesque, Inter_Tight, Instrument_Serif, Inknut_Antiqua } from "next/font/google";

export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

export const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-inter-tight",
  display: "swap",
});

export const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const inknutAntiqua = Inknut_Antiqua({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-inknut-antiqua",
  display: "swap",
});