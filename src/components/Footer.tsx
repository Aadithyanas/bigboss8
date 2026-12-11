import { Instagram, Shield } from "lucide-react";
import type { LegalTab } from "./LegalModal";

interface FooterProps {
  onOpenLegal: (tab: Exclude<LegalTab, null>) => void;
}

const INSTAGRAM_URL = "https://www.instagram.com/aaddiii.x/";

export function Footer({ onOpenLegal }: FooterProps) {
  return (
    <footer className="border-t border-[#D4AF37]/20 bg-[#060606] px-4 py-14 pb-20 sm:px-6 md:pb-14 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
          {/* Brand & About */}
          <div>
            <h3 className="font-display text-2xl tracking-wider text-white">
              BIGG BOSS <span className="text-gold-metallic">MALAYALAM 8</span>
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              An unofficial fan-created polling stage for Season 8 supporters.
              Built with verified Google authentication, server-side rate
              limiting, and strict one-vote-per-account database integrity.
            </p>
          </div>

          {/* Links */}
          <div>
            <h4 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Poll Information
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-zinc-300">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal("about")}
                  className="transition hover:text-[#F3E5AB]"
                >
                  About This Fan Poll
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal("privacy")}
                  className="transition hover:text-[#F3E5AB]"
                >
                  Privacy Policy &amp; Anti-Abuse Controls
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal("terms")}
                  className="transition hover:text-[#F3E5AB]"
                >
                  Terms and Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal("contact")}
                  className="transition hover:text-[#F3E5AB]"
                >
                  Contact Information
                </button>
              </li>
            </ul>
          </div>

          {/* Contact & Integrity */}
          <div>
            <h4 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Contact &amp; Fair Play
            </h4>
            <p className="mt-3 text-xs text-zinc-400">
              Questions or photo updates:{" "}
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#F3E5AB] underline decoration-[#D4AF37]/40 underline-offset-2 hover:text-white"
              >
                <Instagram className="h-3.5 w-3.5 text-[#D4AF37]" />
                @aaddiii.x
              </a>
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-[#111111] p-3 text-[11px] leading-relaxed text-zinc-400">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
              <span>
                One verified Google account equals one vote (changeable anytime
                while voting is live). Rate limits, authentication checks, and
                unique database constraints deter spam and duplicate entries.
              </span>
            </div>
          </div>
        </div>

        {/* Required Official Disclaimer */}
        <div className="mt-10 rounded-2xl border border-white/10 bg-[#0d0d0d] p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
            Disclaimer
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
            This is an unofficial fan-created voting platform. It is not
            affiliated with, endorsed by, or connected to the official Bigg Boss
            television programme or its broadcaster. Votes on this platform are
            for entertainment purposes only and do not influence the official
            show.
          </p>
        </div>

        <p className="mt-6 text-center font-mono text-[11px] text-zinc-500">
          &copy; {new Date().getFullYear()} Bigg Boss Malayalam 8 Unofficial Fan
          Poll. For Entertainment Purposes Only.
        </p>
      </div>
    </footer>
  );
}
