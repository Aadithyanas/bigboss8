import { AnimatePresence, motion } from "framer-motion";
import { Instagram, X } from "lucide-react";

export type LegalTab = "about" | "privacy" | "terms" | "contact" | null;

interface LegalModalProps {
  activeTab: LegalTab;
  onClose: () => void;
}

const INSTAGRAM_URL = "https://www.instagram.com/aaddiii.x/";

export function LegalModal({ activeTab, onClose }: LegalModalProps) {
  const content: Record<
    Exclude<LegalTab, null>,
    { title: string; paragraphs: string[] }
  > = {
    about: {
      title: "About This Fan Poll",
      paragraphs: [
        "Bigg Boss Malayalam 8 Fan Poll is an independent, fan-created community voting platform built to celebrate Season 8 finalists.",
        "Every vote is stored in a PostgreSQL database protected by Row Level Security, unique per-user constraints, and server-side validation.",
        "This platform is unofficial and has no affiliation with the television show or its broadcasters.",
      ],
    },
    privacy: {
      title: "Privacy Policy & Anti-Abuse Notice",
      paragraphs: [
        "We use Google Sign-In via Supabase Authentication strictly to verify your session and enforce one active vote per account.",
        "Your email address and Google profile details are never displayed publicly on the site or in public results. Only aggregated contestant vote totals and percentages are shown publicly.",
        "Transparency on Anti-Abuse Controls: While one vote per Google account prevents duplicate votes from the same account, it cannot guarantee one human per vote if someone uses multiple accounts. To deter automated abuse, we combine Google OAuth authentication, Edge and PostgreSQL sliding-window rate limiting, and a unique database constraint on votes.",
      ],
    },
    terms: {
      title: "Terms & Conditions",
      paragraphs: [
        "By participating in this poll, you agree to cast one vote using your personal Google account (which you may switch while voting is open) and refrain from automated scripting or vote manipulation.",
        "Votes cast on this platform are irrevocable once voting closes. Poll administrators reserve the right to close voting or hide public results at any time.",
        "All results are strictly for fan entertainment and do not reflect or influence official show eliminations or finale outcomes.",
      ],
    },
    contact: {
      title: "Contact Information",
      paragraphs: [
        "For contestant image updates, takedown requests, or technical feedback regarding this unofficial fan poll, reach out on Instagram:",
        "For official show voting or inquiries, please use the broadcaster's official application and channels.",
      ],
    },
  };

  const current = activeTab ? content[activeTab] : null;

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            className="glass-panel relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="absolute right-4 top-4 rounded-full p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <h2
              id="legal-modal-title"
              className="font-display text-3xl tracking-wider text-gold-metallic"
            >
              {current.title}
            </h2>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
              {current.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}

              {activeTab === "contact" && (
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 py-2 text-xs font-bold text-[#F3E5AB] transition hover:bg-[#D4AF37]/20"
                >
                  <Instagram className="h-4 w-4 text-[#D4AF37]" />
                  instagram.com/aaddiii.x
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full rounded-xl border border-[#D4AF37]/40 bg-[#151515] py-3 text-xs font-bold uppercase tracking-wider text-[#F3E5AB] transition hover:bg-[#D4AF37]/15"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
