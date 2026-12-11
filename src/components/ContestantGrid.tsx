import { useState } from "react";
import { motion } from "framer-motion";
import { PopperBurst } from "./PopperBurst";
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import {
  getContestantFallbackUrl,
  getContestantImagePosition,
  getContestantImageStyle,
} from "../lib/imageFraming";
import type {
  Contestant,
  VoteRecord,
  VotingResultItem,
} from "../types/database";

interface ContestantGridProps {
  contestants: Contestant[];
  results: VotingResultItem[];
  resultsPublic: boolean;
  isAdmin: boolean;
  loading: boolean;
  submittingContestantId: string | null;
  pendingVoteContestantId?: string | null;
  userVote: VoteRecord | null;
  votingEnabled: boolean;
  isAuthenticated: boolean;
  onVoteContestant: (contestant: Contestant) => void;
}

export function ContestantGrid({
  contestants,
  results,
  resultsPublic,
  isAdmin,
  loading,
  submittingContestantId,
  pendingVoteContestantId = null,
  userVote,
  votingEnabled,
  isAuthenticated,
  onVoteContestant,
}: ContestantGridProps) {
  const [burstKeys, setBurstKeys] = useState<Record<string, number>>({});
  const [jumpBurstKey, setJumpBurstKey] = useState(0);

  const effectiveVotedId = pendingVoteContestantId ?? userVote?.contestant_id ?? null;
  const votedContestant = contestants.find((c) => c.id === effectiveVotedId);
  const isSyncingVote = Boolean(
    pendingVoteContestantId && pendingVoteContestantId !== userVote?.contestant_id
  );
  const isSubmittingAny = Boolean(submittingContestantId);
  const canShowCounts = resultsPublic || isAdmin;

  const triggerVotePopper = (contestant: Contestant) => {
    setBurstKeys((prev) => ({
      ...prev,
      [contestant.id]: (prev[contestant.id] ?? 0) + 1,
    }));
    onVoteContestant(contestant);
  };

  const statsById = results.reduce<Record<string, VotingResultItem>>(
    (acc, r) => {
      acc[r.contestant_id] = r;
      return acc;
    },
    {}
  );

  return (
    <section
      id="vote"
      className="relative mx-auto max-w-7xl overflow-hidden px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
    >
      {/* Subtle ambient glow behind section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-28 h-[420px] w-full max-w-[780px] -translate-x-1/2 rounded-full bg-[#D4AF37]/[0.05] blur-[140px]"
      />

      {/* Section Header */}
      <div className="relative mb-8 flex flex-col gap-3 md:mb-12 md:flex-row md:items-end md:justify-between">
        <div className="text-center md:text-left">
          <div className="mb-1.5 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-[#D4AF37]">
            <Crown className="h-3.5 w-3.5" />
            Top 5 Finalists
          </div>
          <h2 className="font-display text-4xl tracking-wider text-white sm:text-5xl">
            CHOOSE YOUR <span className="text-gold-metallic">WINNER</span>
          </h2>
        </div>

        <p className="mx-auto max-w-md text-center text-xs text-zinc-400 sm:text-sm md:mx-0 md:text-right">
          {votingEnabled
            ? "Tap a finalist to cast your vote immediately. One vote per account — switch anytime while live."
            : "Voting is currently paused by the administrator."}
        </p>
      </div>

      {/* Status Banners */}
      {!votingEnabled && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#E50914]/40 bg-[#E50914]/10 px-4 py-3 text-xs text-red-200 backdrop-blur-xl sm:px-5 sm:py-4 sm:text-sm">
          <Lock className="h-4 w-4 shrink-0 text-[#E50914] sm:h-5 sm:w-5" />
          <div>
            <p className="font-semibold text-white">Voting is currently closed.</p>
            <p className="text-[11px] text-red-200/80 sm:text-xs">
              Polling lines have been paused. Check the live standings below.
            </p>
          </div>
        </div>
      )}

      {isAuthenticated && (userVote || pendingVoteContestantId) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex flex-col justify-between gap-3 rounded-2xl bg-[#101013] px-4 py-3 sm:flex-row sm:items-center sm:px-5 sm:py-4"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D4AF37] sm:h-5 sm:w-5" />
            <div>
              <p className="text-xs font-semibold text-white sm:text-sm">
                Current vote:{" "}
                <span className="text-[#F3E5AB]">
                  {votedContestant ? votedContestant.name : "Selected Finalist"}
                </span>
                {isSyncingVote && (
                  <span className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] font-medium text-amber-300/90">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving...
                  </span>
                )}
              </p>
              <p className="text-[11px] text-zinc-400 sm:text-xs">
                {votingEnabled
                  ? "Tap another finalist anytime to switch your vote."
                  : "Voting is currently closed."}
              </p>
            </div>
          </div>
          <div className="relative inline-flex shrink-0">
            <PopperBurst burstKey={jumpBurstKey} variant="button" />
            <motion.a
              href="#results"
              onClick={() => setJumpBurstKey((k) => k + 1)}
              whileTap={{ scale: 0.92 }}
              whileHover={{ scale: 1.03 }}
              transition={{ type: "spring", stiffness: 500, damping: 24 }}
              className="inline-flex w-full items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F3E5AB] transition hover:bg-[#D4AF37]/20 sm:w-auto sm:py-2 sm:text-xs"
            >
              Jump to Results
            </motion.a>
          </div>
        </motion.div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <>
          {/* Mobile Circle Skeletons */}
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-6 md:hidden">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex w-[28%] flex-col items-center">
                <div className="h-20 w-20 animate-pulse rounded-full bg-zinc-800/80" />
                <div className="mt-2 h-3 w-14 animate-pulse rounded bg-zinc-800" />
              </div>
            ))}
          </div>

          {/* Desktop Card Skeletons */}
          <div className="hidden gap-6 md:grid md:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="aspect-[3/4.3] w-full animate-pulse rounded-[26px] bg-black"
              />
            ))}
          </div>
        </>
      ) : contestants.length === 0 ? (
        <div className="rounded-3xl bg-[#0d0d0f] px-6 py-14 text-center">
          <p className="text-base font-semibold text-zinc-200">
            No active contestants are available right now.
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Administrators can add or activate contestants from the Admin
            Dashboard.
          </p>
        </div>
      ) : (
        <>
          {/* MOBILE COMPACT 3-COLUMN CIRCULAR AVATAR GRID (matches reference mobile UI) */}
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-6 md:hidden">
            {contestants.map((contestant, index) => {
              const isVotedFor = effectiveVotedId === contestant.id;
              const isThisSubmitting = submittingContestantId === contestant.id;
              const isDisabled = !votingEnabled || isVotedFor || isSubmittingAny;
              const stats = statsById[contestant.id];
              const percentage = Number(stats?.percentage ?? 0);

              return (
                <motion.button
                  key={`mobile-${contestant.id}`}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => triggerVotePopper(contestant)}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.35, delay: index * 0.05 }}
                  whileTap={isDisabled ? undefined : { scale: 0.88 }}
                  className="group relative flex w-[28%] max-w-[104px] flex-col items-center text-center focus:outline-none disabled:cursor-default"
                >
                  <div className="relative">
                    <PopperBurst
                      burstKey={burstKeys[contestant.id] ?? 0}
                      variant="avatar"
                    />
                    <div
                      className={`relative h-20 w-20 overflow-hidden rounded-full bg-[#1a1b20] transition-all duration-200 sm:h-24 sm:w-24 ${
                        isVotedFor
                          ? "ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#080808] shadow-[0_0_24px_rgba(212,175,55,0.5)]"
                          : "ring-1 ring-white/15 group-hover:ring-[#D4AF37]/60"
                      }`}
                    >
                      <img
                        src={
                          contestant.image_url ||
                          getContestantFallbackUrl(contestant.contestant_number)
                        }
                        alt={contestant.name}
                        loading="lazy"
                        style={getContestantImageStyle(contestant.image_url)}
                        className={`h-full w-full object-cover ${getContestantImagePosition(
                          contestant.image_url
                        )}`}
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (!target.dataset.fallbackApplied) {
                            target.dataset.fallbackApplied = "true";
                            target.src = getContestantFallbackUrl(
                              contestant.contestant_number
                            );
                          }
                        }}
                      />

                      {isThisSubmitting && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/65">
                          <Loader2 className="h-5 w-5 animate-spin text-[#F3E5AB]" />
                        </div>
                      )}
                    </div>

                    {/* Floating Status / Number Pill like reference badge */}
                    {isVotedFor ? (
                      <motion.span
                        initial={{ scale: 0, rotate: -45 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 460, damping: 18 }}
                        className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#D4AF37] text-black shadow-md"
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </motion.span>
                    ) : (
                      <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-white/15 bg-[#121318] px-1 font-mono text-[9px] font-bold text-zinc-200">
                        {String(contestant.contestant_number).padStart(2, "0")}
                      </span>
                    )}
                  </div>

                  <span
                    className={`mt-2 line-clamp-1 w-full text-xs font-semibold ${
                      isVotedFor ? "text-[#F3E5AB]" : "text-white"
                    }`}
                  >
                    {contestant.name.split(" ")[0]}
                  </span>

                  <span className="mt-0.5 font-mono text-[10px] text-zinc-400">
                    {isVotedFor
                      ? canShowCounts
                        ? `${percentage.toFixed(0)}% • Voted`
                        : "Voted"
                      : !votingEnabled
                        ? "Closed"
                        : !isAuthenticated
                          ? "Login"
                          : canShowCounts
                            ? `${percentage.toFixed(0)}% • Vote`
                            : "Tap Vote"}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* DESKTOP & TABLET FULL-BLEED BLACK CARDS */}
          <div className="relative hidden gap-6 md:grid md:grid-cols-3 lg:grid-cols-5">
            {contestants.map((contestant, index) => {
              const isVotedFor = effectiveVotedId === contestant.id;
              const isThisSubmitting = submittingContestantId === contestant.id;
              const isDisabled = !votingEnabled || isVotedFor || isSubmittingAny;
              const stats = statsById[contestant.id];
              const voteCount = stats?.vote_count ?? 0;
              const percentage = Number(stats?.percentage ?? 0);

              return (
                <motion.article
                  key={contestant.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: index * 0.06 }}
                  whileHover={isDisabled ? undefined : { y: -8 }}
                  className={`group relative flex aspect-[3/4.35] w-full flex-col justify-end overflow-hidden rounded-[26px] bg-black transition-all duration-300 ${
                    isVotedFor
                      ? "ring-2 ring-[#D4AF37]/80 shadow-[0_24px_60px_-12px_rgba(212,175,55,0.45)]"
                      : "shadow-[0_24px_50px_-14px_rgba(0,0,0,0.95)] hover:shadow-[0_26px_55px_-14px_rgba(212,175,55,0.22)]"
                  }`}
                >
                  {/* Soft smoky studio backlight behind transparent PNG cutout */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1/2 top-8 h-56 w-56 -translate-x-1/2 rounded-full blur-[55px] transition-opacity duration-300 ${
                      isVotedFor
                        ? "bg-[#D4AF37]/28 opacity-100"
                        : "bg-white/[0.08] opacity-75 group-hover:bg-[#D4AF37]/20"
                    }`}
                  />

                  {/* Full-bleed Transparent PNG Portrait */}
                  <img
                    src={
                      contestant.image_url ||
                      getContestantFallbackUrl(contestant.contestant_number)
                    }
                    alt={contestant.name}
                    loading="lazy"
                    style={getContestantImageStyle(contestant.image_url)}
                    className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 ${getContestantImagePosition(
                      contestant.image_url
                    )}`}
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = "true";
                        target.src = getContestantFallbackUrl(
                          contestant.contestant_number
                        );
                      }
                    }}
                  />

                  <span className="absolute left-3.5 top-3.5 z-20 inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 font-mono text-[11px] font-bold text-white/90 backdrop-blur-md">
                    #{String(contestant.contestant_number).padStart(2, "0")}
                  </span>

                  {/* Progressive Backdrop Blur Mask */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] backdrop-blur-md"
                    style={{
                      maskImage:
                        "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.55) 35%, black 72%, black 100%)",
                      WebkitMaskImage:
                        "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.55) 35%, black 72%, black 100%)",
                    }}
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-black via-black/90 via-48% to-transparent"
                  />

                  <div className="relative z-10 px-4 pb-4 pt-4">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-[16px] font-bold tracking-tight text-white">
                        {contestant.name}
                      </h3>
                      <BadgeCheck
                        className={`h-4 w-4 shrink-0 ${
                          isVotedFor
                            ? "fill-[#D4AF37] text-black"
                            : "fill-white text-black"
                        }`}
                        aria-label="Verified Finalist"
                      />
                    </div>

                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-300/85">
                      Season 8 Top 5 Finalist • Unofficial fan poll contender.
                    </p>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 font-mono text-xs text-zinc-300">
                        <span
                          className="inline-flex items-center gap-1"
                          title="Total votes"
                        >
                          <Users className="h-3.5 w-3.5 text-zinc-400" />
                          <span>
                            {canShowCounts ? voteCount.toLocaleString() : "--"}
                          </span>
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title="Vote share"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                          <span>
                            {canShowCounts ? `${percentage.toFixed(0)}%` : "--"}
                          </span>
                        </span>
                      </div>

                      <div className="relative shrink-0">
                        <PopperBurst
                          burstKey={burstKeys[contestant.id] ?? 0}
                          variant="button"
                        />
                        <motion.button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => triggerVotePopper(contestant)}
                          whileTap={isDisabled ? undefined : { scale: 0.88 }}
                          whileHover={isDisabled ? undefined : { scale: 1.05 }}
                          transition={{ type: "spring", stiffness: 520, damping: 22 }}
                          className={`relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors duration-200 ${
                            isVotedFor
                              ? "cursor-default bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-black shadow-gold"
                              : !votingEnabled
                                ? "cursor-not-allowed bg-zinc-800 text-zinc-500"
                                : isThisSubmitting
                                  ? "bg-white text-black opacity-85"
                                  : "bg-white text-black shadow-md hover:bg-[#F3E5AB] disabled:opacity-50"
                          }`}
                        >
                          {isThisSubmitting ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>{userVote ? "Switching" : "Voting"}</span>
                            </>
                          ) : isVotedFor ? (
                            <>
                              <span>Voted</span>
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            </>
                          ) : !votingEnabled ? (
                            <span>Closed</span>
                          ) : !isAuthenticated ? (
                            <>
                              <span>Login</span>
                              <Plus className="h-3.5 w-3.5" />
                            </>
                          ) : userVote ? (
                            <>
                              <span>Switch</span>
                              <Plus className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              <span>Vote</span>
                              <Plus className="h-3.5 w-3.5" />
                            </>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
