import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[#E8E2D9] py-12">
      <div className="max-w-[1120px] mx-auto px-6 md:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="text-[32px] font-medium tracking-[-0.005em] text-[#1A1A1E] leading-none">
            Parakh<span className="text-[#FF5C1A]">.</span>
          </div>
          <p className="mt-2 text-[13px] text-[#6B6B6B]">
            Team Yzon · Built for Sarvam’s voice team to find and reproduce real failures.
          </p>
        </div>
        <div className="flex items-center gap-6 text-[13px] text-[#6B6B6B]">
          <Link href="/vote" className="hover:text-[#1A1A1E] transition-colors">
            Blind voting
          </Link>
          <Link href="/report" className="hover:text-[#1A1A1E] transition-colors">
            Failure report
          </Link>
        </div>
      </div>
    </footer>
  );
}
