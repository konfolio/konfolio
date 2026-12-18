import Navbar from "@/components/Navbar";
import HeroFrame from "@/components/HeroFrame";
import HeroPhotoMosaic from "@/components/HeroPhotoMosaic";
import HomeViewTracker from "@/components/HomeViewTracker";

function Section({
  children,
  index,
  className = "",
}: {
  children: React.ReactNode;
  index: number;
  className?: string;
}) {
  const isAlt = index % 2 === 1;

  return (
    <section className={`${isAlt ? "bg-white" : "bg-[#F7F7F7]"} ${className}`}>
      <div className="w-full h-full max-w-[1512px] mx-auto overflow-visible">
        {children}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col overflow-x-clip bg-[#F7F7F7]">
      <HomeViewTracker />
      <Navbar />

      <Section index={0} className="flex-1">
        <div className="h-full min-h-[800px] pb-[40px] xl:min-h-[780px] px-[25px] sm:px-10 lg:px-[150px] relative overflow-visible">
          {/* Left: photo mosaic */}
          <div className="relative xl:-translate-x-[110px] xl:-translate-y-[80px]">
            <HeroPhotoMosaic />
          </div>

          <div className="relative z-10 mt-[40px] flex w-full justify-center xl:mt-[121px] xl:ml-auto xl:block xl:w-fit xl:translate-x-[100px]">
            <HeroFrame />
          </div>
        </div>
      </Section>

    </main>
  );
}
