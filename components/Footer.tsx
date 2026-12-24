import Link from "next/link";
import MailIcon from "@/components/icons/MailIcon";
import InstagramIcon from "@/components/icons/InstagramIcon";
import { inknut } from "@/app/fonts";

const footerLink =
  "relative text-[16px] leading-[140%] font-normal text-zinc-900 whitespace-nowrap transition-all duration-100 ease-out hover:font-semibold";

const supportEmail =
  "mailto:konfolios@gmail.com?subject=Konfolio%20Support%20Request&body=Hi%20Konfolio%2C%0A%0AI%20need%20help%20with%3A%0A";

const reportIssueEmail =
  "mailto:konfolios@gmail.com?subject=Konfolio%20Bug%20Report&body=Issue%20Description%3A%0A%0ASteps%20to%20Reproduce%3A%0A%0AExpected%20Behavior%3A%0A%0AActual%20Behavior%3A";

/* Replace with Konfolio's real Instagram handle */
const instagramUrl = "https://www.instagram.com/konfolio";

function ReachOut({ className }: { className: string }) {
  const iconLink =
    "inline-flex items-center justify-center text-zinc-900 transition-opacity duration-100 hover:opacity-60";

  return (
    <div className={`flex items-center gap-[12px] text-[14.5px] leading-[140%] font-normal text-zinc-900 ${className}`}>
      <span>Reach us here</span>
      <a href="mailto:konfolios@gmail.com" aria-label="Email Konfolio" className={iconLink}>
        <MailIcon className="h-[27px] w-[27px]" />
      </a>
      <a
        href={instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Konfolio on Instagram"
        className={iconLink}
      >
        <InstagramIcon className="h-[27px] w-[27px]" />
      </a>
    </div>
  );
}

export default function Footer() {
  return (
    <footer className="w-full bg-white">
      {/* MOBILE */}
      <div className="px-[25px] pt-[48px] pb-[30px] lg:hidden">
        <div className="flex flex-col items-center gap-[40px]">
          {/* Logo centered */}
          <Link
            href="/"
            className={`${inknut.className} text-[18.12px] leading-[100%] tracking-[-0.02em] font-semibold text-zinc-900`}
          >
            konfolio
          </Link>

          {/* Vertical nav buttons */}
          <div className="w-full flex flex-col items-center gap-[25px]">
            <a href="/explore" className={footerLink}>
              Explore
            </a>

            <a href={supportEmail} className={footerLink}>
              Support
            </a>

            <a href={reportIssueEmail} className={footerLink}>
              Report Issue
            </a>

            <Link href="/terms-of-service" className={footerLink}>
              Terms of Service
            </Link>
          </div>

          <ReachOut className="justify-center" />

          {/* All rights reserved */}
          <p className="text-[12px] leading-[140%] font-normal text-zinc-700 text-center">
            All Rights Reserved. Konfolio.
          </p>
        </div>
      </div>

      {/* DESKTOP */}
      <div className="hidden lg:block h-[131px]">
        <div className="h-full px-[150px]">
          <div className="w-full max-w-[1212px] mx-auto">
            {/* Row 1 */}
            <div className="pt-[32px] flex items-center justify-between">
              {/* Left */}
              <div className="flex items-center gap-[50px]">
                <Link
                  href="/"
                  className={`${inknut.className} text-[18.12px] leading-[100%] tracking-[-0.02em] font-semibold text-zinc-900`}
                >
                  konfolio
                </Link>

                <a href="/explore" className={`${footerLink} no-shift`} data-text="Explore">
                  Explore
                </a>
                <a href={supportEmail} className={`${footerLink} no-shift`} data-text="Support">
                  Support
                </a>
              </div>

              {/* Right */}
              <div className="flex items-center gap-[50px]">
                <a
                  href={reportIssueEmail}
                  className={`${footerLink} no-shift`}
                  data-text="Report Issue"
                >
                  Report Issue
                </a>
                <Link
                  href="/terms-of-service"
                  className={`${footerLink} no-shift`}
                  data-text="Terms of Service"
                >
                  Terms of Service
                </Link>
              </div>
            </div>

            {/* Row 2 */}
            <div className="pt-[38px] flex items-center justify-between">
              <ReachOut className="justify-start" />

              <p className="text-[12px] leading-[140%] font-normal text-zinc-700 text-right">
                All Rights Reserved. Konfolio.
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}