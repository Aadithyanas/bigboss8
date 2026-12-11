import { motion } from "framer-motion";
import { Radio } from "lucide-react";

interface HeroSectionProps {
  votingEnabled: boolean;
}

export function HeroSection({ votingEnabled }: HeroSectionProps) {
  return (
    <section
      id="home"
      className="relative -mt-12 flex min-h-[84vh] items-center overflow-hidden bg-[#080808] px-4 pb-14 pt-20 sm:-mt-14 sm:min-h-[88vh] sm:px-6 sm:pb-16 sm:pt-24 lg:px-8"
    >
      {/* Visible Hero background image blended into #080808 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <img
          src="/images/bigboss/BIGG_Boss_malayalam_season_8_logo.jpg"
          alt=""
          className="h-full w-full scale-105 object-cover object-center opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080808]/85 via-[#080808]/50 to-[#080808]/35" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/65 via-transparent to-[#080808]" />
      </div>

      {/* Soft smoky radial spotlight shades on pure black */}
      <motion.div
        aria-hidden="true"
        animate={{
          x: [-50, 50, -50],
          opacity: [0.22, 0.38, 0.22],
          scale: [1, 1.07, 1],
        }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-36 left-1/4 h-[500px] w-[500px] -translate-x-1/2 rounded-full bg-[#D4AF37]/18 blur-[140px]"
      />
      <motion.div
        aria-hidden="true"
        animate={{
          x: [45, -45, 45],
          opacity: [0.16, 0.32, 0.16],
          scale: [1.05, 0.96, 1.05],
        }}
        transition={{ duration: 13, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -bottom-32 right-1/4 h-[460px] w-[460px] translate-x-1/2 rounded-full bg-[#E50914]/18 blur-[145px]"
      />

      <div
        aria-hidden="true"
        className="film-grain pointer-events-none absolute inset-0 opacity-25"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
        {/* Left: Broadcast Copy */}
        <div className="text-center lg:col-span-6 lg:text-left">
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-6 inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-white/10 bg-[#141417]/85 px-4 py-1.5 backdrop-blur-xl lg:justify-start"
          >
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em]">
              <Radio
                className={`h-3.5 w-3.5 ${
                  votingEnabled ? "animate-pulse text-[#E50914]" : "text-zinc-500"
                }`}
              />
              <span className={votingEnabled ? "text-[#ff6f76]" : "text-zinc-400"}>
                {votingEnabled ? "LIVE VOTING" : "VOTING CLOSED"}
              </span>
            </span>
            <span className="h-3 w-px bg-white/15" aria-hidden="true" />
            <span className="font-mono text-[11px] text-[#F3E5AB]">
              BIGG BOSS MALAYALAM 8
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08 }}
            className="font-display text-5xl leading-[0.94] tracking-[0.05em] text-white sm:text-7xl md:text-8xl lg:text-[6rem]"
          >
            WHO DESERVES{" "}
            <span className="block text-gold-metallic drop-shadow-[0_0_28px_rgba(212,175,55,0.28)]">
              TO WIN?
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.18 }}
            className="mx-auto mt-5 max-w-xl text-lg font-medium tracking-wide text-zinc-200 sm:text-xl lg:mx-0"
          >
            Your Vote. Your Favourite. Your Winner.
          </motion.p>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.28 }}
            className="mx-auto mt-3 max-w-lg text-sm text-zinc-400 lg:mx-0"
          >
            Each verified Google account gets one vote, and you can switch your
            choice anytime while voting is live.
          </motion.p>
        </div>

        {/* Right: Framed Hero Poster with Glowing Gold Border */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.18 }}
          className="relative mx-auto w-full max-w-[300px] sm:max-w-md lg:col-span-6 lg:max-w-md"
        >
          <div className="relative overflow-hidden rounded-[36px] border-2 border-[#D4AF37]/50 bg-[#0b0b0d] shadow-[0_24px_65px_-12px_rgba(212,175,55,0.38)]">
            <img
              src="/images/bigboss/banner%20post%20ide%20baner.jpg"
              alt="Bigg Boss Malayalam Season 8 Top 5 Finalists"
              className="aspect-[3/4] w-full object-cover object-center"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[34px] ring-1 ring-inset ring-white/10"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
