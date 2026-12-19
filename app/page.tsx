import Footer from "@/components/Footer";
import HomeNavShell from "@/components/home/HomeNavShell";
import HomePage from "@/components/home/HomePage";
import HomeViewTracker from "@/components/HomeViewTracker";
import { bricolage, interTight, instrumentSerif, inknutAntiqua } from "./home-fonts";
import "./home.css";

export default function Home() {
  return (
    <>
      <HomeNavShell />
      <div
        className={`kf-home ${bricolage.variable} ${interTight.variable} ${instrumentSerif.variable} ${inknutAntiqua.variable}`}
      >
        <HomeViewTracker />
        <HomePage />
      </div>
      <Footer />
    </>
  );
}