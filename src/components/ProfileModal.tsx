import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, LogOut, Mail, ShieldCheck, User, X } from "lucide-react";
import type { Contestant, Profile, VoteRecord } from "../types/database";

interface ProfileModalProps {
  open: boolean;
  profile: Profile | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  fallbackEmail?: string | null;
  userVote: VoteRecord | null;
  contestants: Contestant[];
  onOpenAdmin: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export function ProfileModal({
  open,
  profile,
  displayName,
  avatarUrl,
  fallbackEmail,
  userVote,
  contestants,
  onOpenAdmin,
  onLogout,
  onClose,
}: ProfileModalProps) {
  const emailLabel = profile?.email || fallbackEmail || "Google Account";
  const votedContestant = contestants.find(
    (c) => c.id === userVote?.contestant_id
  );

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
          aria-labelledby="profile-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            className="glass-panel relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile dialog"
              className="absolute right-4 top-4 rounded-full p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || "Voter avatar"}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-2xl border border-[#D4AF37]/45 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10">
                  <User className="h-7 w-7 text-[#D4AF37]" />
                </div>
              )}

              <div className="min-w-0">
                <h2
                  id="profile-modal-title"
                  className="truncate font-display text-3xl tracking-wider text-white"
                >
                  {displayName || "VOTER PROFILE"}
                </h2>
                <div className="flex items-center gap-2 truncate text-xs text-zinc-400">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                  <span className="truncate font-mono">{emailLabel}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-[#0d0d0d] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Account Role</span>
                <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2.5 py-0.5 font-mono font-bold uppercase text-[#F3E5AB]">
                  {profile?.role ?? "user"}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Voting Status</span>
                {userVote ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Vote Recorded (1 / 1)
                  </span>
                ) : (
                  <span className="font-semibold text-amber-300">
                    Not Voted Yet
                  </span>
                )}
              </div>

              {userVote && (
                <div className="border-t border-white/10 pt-3 text-xs">
                  <p className="text-zinc-400">Current Finalist</p>
                  <p className="mt-0.5 font-semibold text-white">
                    {votedContestant
                      ? `#${votedContestant.contestant_number} — ${votedContestant.name}`
                      : "Recorded Contestant"}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    {new Date(userVote.created_at).toLocaleString()} • Can be
                    switched anytime while live
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-3">
              {profile?.role === "admin" && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E50914]/50 bg-[#E50914]/15 px-4 py-3 text-xs font-bold uppercase tracking-wider text-red-200 transition hover:bg-[#E50914]/25"
                >
                  <ShieldCheck className="h-4 w-4 text-[#E50914]" />
                  Open Admin Dashboard
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151515] px-4 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200 transition hover:border-white/30 hover:bg-white/5"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
