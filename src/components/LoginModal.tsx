import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2, ShieldCheck, X } from "lucide-react";
import { supabase } from "../lib/supabase";

interface LoginModalProps {
  open: boolean;
  reasonMessage?: string | null;
  pendingContestantId?: string | null;
  onClose: () => void;
}

export const PENDING_VOTE_STORAGE_KEY = "bbm8_pending_contestant_id";

export function LoginModal({
  open,
  reasonMessage,
  pendingContestantId,
  onClose,
}: LoginModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setLoading(false);
    }
  }, [open]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);

    try {
      if (pendingContestantId) {
        sessionStorage.setItem(PENDING_VOTE_STORAGE_KEY, pendingContestantId);
      } else {
        sessionStorage.removeItem(PENDING_VOTE_STORAGE_KEY);
      }

      const redirectUrl = window.location.origin;

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (oauthError) {
        sessionStorage.removeItem(PENDING_VOTE_STORAGE_KEY);
        if (oauthError.message.toLowerCase().includes("not enabled")) {
          setError(
            "Google provider is not enabled in Supabase Dashboard yet (Authentication → Sign In / Providers → Google)."
          );
        } else {
          setError(oauthError.message);
        }
        setLoading(false);
      }
    } catch {
      sessionStorage.removeItem(PENDING_VOTE_STORAGE_KEY);
      setError("Unable to start Google Sign-In. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.22 }}
            className="glass-panel relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close login dialog"
              className="absolute right-4 top-4 rounded-full p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-6 text-center">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F3E5AB]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
                Verified Voter Access
              </div>
              <h2
                id="login-modal-title"
                className="font-display text-3xl tracking-wider text-white sm:text-4xl"
              >
                SIGN IN TO VOTE
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                {reasonMessage ||
                  "Continue with your Google account to cast your vote. You get one vote and can change it anytime while voting is live."}
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#E50914]/45 bg-[#E50914]/15 px-3.5 py-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E50914]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-zinc-900 shadow-lg transition hover:bg-zinc-100 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin text-zinc-700" />
                  Redirecting to Google...
                </>
              ) : (
                <>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Continue with Google
                </>
              )}
            </button>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-zinc-500">
              We only use your Google email to verify your session and prevent
              duplicate votes. Your email is never shown publicly.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
