import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type { Session } from "@supabase/supabase-js";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { AdminDashboardModal } from "./components/AdminDashboardModal";
import { ContestantGrid } from "./components/ContestantGrid";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { HeroSection } from "./components/HeroSection";
import { LegalModal, type LegalTab } from "./components/LegalModal";
import {
  LoginModal,
  PENDING_VOTE_STORAGE_KEY,
} from "./components/LoginModal";
import { ProfileModal } from "./components/ProfileModal";
import { ResultsSection } from "./components/ResultsSection";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import {
  fetchActiveContestants,
  fetchAppSettings,
  fetchUserProfile,
  fetchUserVote,
  fetchVotingResults,
  submitVote,
} from "./services/votingService";
import type {
  AppSettings,
  Contestant,
  Profile,
  VoteRecord,
  VotingResultsPayload,
} from "./types/database";

const RESULTS_POLL_INTERVAL_MS = 20_000;
const VOTE_DEBOUNCE_MS = 450;
const VOTE_THROTTLE_COOLDOWN_MS = 2_000;
const MANUAL_REFRESH_THROTTLE_MS = 3_000;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userVote, setUserVote] = useState<VoteRecord | null>(null);
  const [userStateReady, setUserStateReady] = useState(false);

  const [contestants, setContestants] = useState<Contestant[]>([]);
  const [contestantsLoading, setContestantsLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings>({
    id: 1,
    voting_enabled: true,
    results_public: true,
  });

  const [resultsData, setResultsData] = useState<VotingResultsPayload | null>(
    null
  );
  const [resultsLoading, setResultsLoading] = useState(true);
  const [resultsRefreshing, setResultsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [submittingContestantId, setSubmittingContestantId] = useState<
    string | null
  >(null);
  const [pendingVoteContestantId, setPendingVoteContestantId] = useState<
    string | null
  >(null);
  const [pendingContestantIdForLogin, setPendingContestantIdForLogin] =
    useState<string | null>(null);

  const voteDebounceTimerRef = useRef<number | null>(null);
  const queuedVoteRef = useRef<{
    contestant: Contestant;
    session: Session;
  } | null>(null);
  const voteInFlightRef = useRef(false);
  const lastVoteTimestampRef = useRef(0);
  const userVoteRef = useRef<VoteRecord | null>(null);
  const publicLoadInFlightRef = useRef(false);
  const lastManualRefreshRef = useRef(0);

  useEffect(() => {
    userVoteRef.current = userVote;
  }, [userVote]);

  const [loginOpen, setLoginOpen] = useState(false);
  const [loginReason, setLoginReason] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>(null);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
      window.setTimeout(() => {
        setToast((current) => (current?.message === message ? null : current));
      }, 4000);
    },
    []
  );

  const loadResultsOnly = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const votingResults = await fetchVotingResults();
      setResultsData(votingResults);
      setLastUpdated(new Date());
    } catch {
      // Non-fatal: background polling will catch up cleanly
    }
  }, []);

  const loadPublicData = useCallback(
    async (isManualRefresh = false) => {
      if (!isSupabaseConfigured) {
        setContestantsLoading(false);
        setResultsLoading(false);
        return;
      }

      if (isManualRefresh) {
        const now = Date.now();
        if (now - lastManualRefreshRef.current < MANUAL_REFRESH_THROTTLE_MS) {
          return;
        }
        lastManualRefreshRef.current = now;
      }

      if (publicLoadInFlightRef.current) {
        return;
      }
      publicLoadInFlightRef.current = true;

      if (isManualRefresh) {
        setResultsRefreshing(true);
      }

      try {
        const [activeContestants, appSettings, votingResults] =
          await Promise.all([
            fetchActiveContestants(),
            fetchAppSettings(),
            fetchVotingResults(),
          ]);
        setContestants(activeContestants);
        setSettings(appSettings);
        setResultsData(votingResults);
        setLastUpdated(new Date());
      } catch (err) {
        showToast(
          "error",
          err instanceof Error
            ? err.message
            : "Unable to load live poll data. Please check your connection."
        );
      } finally {
        publicLoadInFlightRef.current = false;
        setContestantsLoading(false);
        setResultsLoading(false);
        setResultsRefreshing(false);
      }
    },
    [showToast]
  );

  const loadUserState = useCallback(async (currentSession: Session | null) => {
    if (!currentSession?.user || !isSupabaseConfigured) {
      setProfile(null);
      setUserVote(null);
      setUserStateReady(true);
      return;
    }

    setUserStateReady(false);
    try {
      const [userProfile, existingVote] = await Promise.all([
        fetchUserProfile(currentSession.user.id),
        fetchUserVote(currentSession.user.id),
      ]);
      setProfile(userProfile);
      setUserVote(existingVote);
    } catch {
      // Keep session active even if optional profile fetch retries
    } finally {
      setUserStateReady(true);
    }
  }, []);

  const clearPendingVoteTimer = useCallback(() => {
    if (voteDebounceTimerRef.current !== null) {
      window.clearTimeout(voteDebounceTimerRef.current);
      voteDebounceTimerRef.current = null;
    }
  }, []);

  const flushQueuedVote = useCallback(async () => {
    const queued = queuedVoteRef.current;
    if (!queued) {
      setPendingVoteContestantId(null);
      return;
    }

    if (voteInFlightRef.current) {
      return;
    }

    const waitMs =
      lastVoteTimestampRef.current + VOTE_THROTTLE_COOLDOWN_MS - Date.now();
    if (waitMs > 0) {
      clearPendingVoteTimer();
      voteDebounceTimerRef.current = window.setTimeout(() => {
        voteDebounceTimerRef.current = null;
        void flushQueuedVote();
      }, waitMs);
      return;
    }

    // Consume only the latest target contestant; skip DB call if already saved
    queuedVoteRef.current = null;
    if (userVoteRef.current?.contestant_id === queued.contestant.id) {
      setPendingVoteContestantId(null);
      return;
    }

    voteInFlightRef.current = true;
    setSubmittingContestantId(queued.contestant.id);

    try {
      const response = await submitVote(queued.contestant.id);
      lastVoteTimestampRef.current = Date.now();

      if (!response.success) {
        setPendingVoteContestantId((curr) =>
          curr === queued.contestant.id ? null : curr
        );
        showToast("error", response.message);
        if (response.code === "VOTING_CLOSED") {
          await loadPublicData(false);
        }
        return;
      }

      if (response.vote) {
        setUserVote({
          id: response.vote.id,
          user_id: queued.session.user.id,
          contestant_id: response.vote.contestant_id,
          created_at: response.vote.created_at,
        });
      }
      setPendingVoteContestantId((curr) =>
        curr === queued.contestant.id ? null : curr
      );
      showToast("success", `${response.message} (${queued.contestant.name})`);
      await loadResultsOnly();
    } catch {
      lastVoteTimestampRef.current = Date.now();
      setPendingVoteContestantId((curr) =>
        curr === queued.contestant.id ? null : curr
      );
      showToast("error", "Unable to submit vote right now.");
    } finally {
      voteInFlightRef.current = false;
      setSubmittingContestantId(null);

      // If the user clicked a newer contestant while the previous request was running,
      // wait out the throttle cooldown and flush only the latest queued choice.
      if (queuedVoteRef.current) {
        const nextDelay = Math.max(
          VOTE_DEBOUNCE_MS,
          lastVoteTimestampRef.current + VOTE_THROTTLE_COOLDOWN_MS - Date.now()
        );
        clearPendingVoteTimer();
        voteDebounceTimerRef.current = window.setTimeout(() => {
          voteDebounceTimerRef.current = null;
          void flushQueuedVote();
        }, nextDelay);
      }
    }
  }, [clearPendingVoteTimer, loadPublicData, loadResultsOnly, showToast]);

  const scheduleVoteSubmit = useCallback(
    (contestant: Contestant, activeSession: Session, immediate = false) => {
      queuedVoteRef.current = { contestant, session: activeSession };
      setPendingVoteContestantId(contestant.id);
      clearPendingVoteTimer();

      const cooldownRemaining =
        lastVoteTimestampRef.current + VOTE_THROTTLE_COOLDOWN_MS - Date.now();
      const delay = immediate
        ? Math.max(0, cooldownRemaining)
        : Math.max(VOTE_DEBOUNCE_MS, cooldownRemaining);

      if (delay === 0 && !voteInFlightRef.current) {
        void flushQueuedVote();
        return;
      }

      voteDebounceTimerRef.current = window.setTimeout(() => {
        voteDebounceTimerRef.current = null;
        void flushQueuedVote();
      }, delay);
    },
    [clearPendingVoteTimer, flushQueuedVote]
  );

  useEffect(() => {
    return () => {
      clearPendingVoteTimer();
    };
  }, [clearPendingVoteTimer]);

  // Hydrate OAuth redirect (PKCE ?code= or legacy #access_token= + refresh_token) & session listener
  useEffect(() => {
    loadPublicData(false);
    if (!isSupabaseConfigured) return;

    let mounted = true;

    const initAuth = async () => {
      const url = new URL(window.location.href);
      const searchParams = url.searchParams;
      const rawHash = window.location.hash;
      const tokenHashIdx = rawHash.indexOf("access_token=");
      const hashQuery =
        tokenHashIdx >= 0
          ? rawHash.slice(tokenHashIdx)
          : rawHash.startsWith("#")
            ? rawHash.slice(1)
            : rawHash;
      const hashParams = new URLSearchParams(hashQuery);

      const oauthError =
        searchParams.get("error_description") ||
        hashParams.get("error_description") ||
        searchParams.get("error") ||
        hashParams.get("error");

      if (oauthError) {
        if (mounted) {
          showToast(
            "error",
            decodeURIComponent(oauthError.replace(/\+/g, " "))
          );
        }
        window.history.replaceState(null, "", window.location.pathname);
      }

      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      if (accessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        window.history.replaceState(null, "", window.location.pathname);
      }

      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      if (searchParams.has("code") && data.session) {
        window.history.replaceState(null, "", window.location.pathname);
        setLoginOpen(false);
        document.getElementById("vote")?.scrollIntoView({ behavior: "smooth" });
      }

      setSession(data.session);
      await loadUserState(data.session);
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      loadUserState(nextSession);

      if (event === "SIGNED_IN" && nextSession) {
        setLoginOpen(false);
        const currentUrl = new URL(window.location.href);
        if (
          currentUrl.searchParams.has("code") ||
          window.location.hash.includes("access_token=")
        ) {
          window.history.replaceState(null, "", window.location.pathname);
          document
            .getElementById("vote")
            ?.scrollIntoView({ behavior: "smooth" });
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadPublicData, loadUserState, showToast]);

  // Auto-submit pending vote after returning from Google OAuth (no confirmation popup)
  useEffect(() => {
    if (!session || !userStateReady || contestantsLoading) return;

    const pendingId = sessionStorage.getItem(PENDING_VOTE_STORAGE_KEY);
    if (!pendingId) return;

    sessionStorage.removeItem(PENDING_VOTE_STORAGE_KEY);
    const target = contestants.find((c) => c.id === pendingId);
    if (!target) return;

    document.getElementById("vote")?.scrollIntoView({ behavior: "smooth" });

    if (!settings.voting_enabled) {
      showToast("error", "Voting is currently closed.");
    } else if (userVote?.contestant_id === target.id) {
      showToast("success", `Your vote is already set to ${target.name}.`);
    } else {
      scheduleVoteSubmit(target, session, true);
    }
  }, [
    session,
    userStateReady,
    contestantsLoading,
    contestants,
    userVote,
    settings.voting_enabled,
    scheduleVoteSubmit,
    showToast,
  ]);

  // Poll results at a gentle interval only while the tab is visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadPublicData(false);
      }
    }, RESULTS_POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [loadPublicData]);

  const handleVoteContestant = (contestant: Contestant) => {
    if (!settings.voting_enabled) {
      showToast("error", "Voting is currently closed.");
      return;
    }

    if (!session) {
      setPendingContestantIdForLogin(contestant.id);
      setLoginReason("Please sign in with Google to cast your vote.");
      setLoginOpen(true);
      return;
    }

    const activeSelectedId =
      pendingVoteContestantId ?? userVote?.contestant_id ?? null;

    if (activeSelectedId === contestant.id) {
      return;
    }

    // If user switched back to their already-saved DB choice before debounce fired, cancel the pending write
    if (userVote?.contestant_id === contestant.id) {
      clearPendingVoteTimer();
      queuedVoteRef.current = null;
      setPendingVoteContestantId(null);
      return;
    }

    scheduleVoteSubmit(contestant, session, false);
  };

  const handleLogout = async () => {
    clearPendingVoteTimer();
    queuedVoteRef.current = null;
    setPendingVoteContestantId(null);
    sessionStorage.removeItem(PENDING_VOTE_STORAGE_KEY);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setUserVote(null);
    setProfileOpen(false);
    setAdminOpen(false);
    await loadPublicData(false);
  };

  const isAdmin = profile?.role === "admin";

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full overflow-x-hidden bg-[#080808] text-white">
        <Header
          isAuthenticated={Boolean(session)}
          profile={profile}
          votingEnabled={settings.voting_enabled}
          onOpenAuth={() => {
            setLoginReason(null);
            setPendingContestantIdForLogin(null);
            setLoginOpen(true);
          }}
          onOpenProfile={() => setProfileOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />

        {/* Global Status Toast */}
        <div className="pointer-events-none fixed inset-x-4 top-20 z-40 flex justify-center">
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.96 }}
                className={`pointer-events-auto flex w-full max-w-lg items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs text-white shadow-2xl backdrop-blur-md ${
                  toast.type === "success"
                    ? "border-[#D4AF37]/60 bg-[#18150c]/95"
                    : "border-[#E50914]/55 bg-[#1b0d0e]/95"
                }`}
                role="status"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {toast.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#E50914]" />
                  )}
                  <span className="break-words">{toast.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Dismiss notification"
                  className="shrink-0 rounded-lg p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <main>
          <HeroSection votingEnabled={settings.voting_enabled} />

          <ContestantGrid
            contestants={contestants}
            results={resultsData?.results ?? []}
            resultsPublic={resultsData?.results_public ?? settings.results_public}
            isAdmin={isAdmin}
            loading={contestantsLoading}
            submittingContestantId={submittingContestantId}
            pendingVoteContestantId={pendingVoteContestantId}
            userVote={userVote}
            votingEnabled={settings.voting_enabled}
            isAuthenticated={Boolean(session)}
            onVoteContestant={handleVoteContestant}
          />

          <ResultsSection
            data={resultsData}
            loading={resultsLoading}
            isRefreshing={resultsRefreshing}
            lastUpdated={lastUpdated}
            isAdmin={isAdmin}
            onRefresh={() => loadPublicData(true)}
          />
        </main>

        <Footer onOpenLegal={(tab) => setLegalTab(tab)} />

        {/* Modals */}
        <LoginModal
          open={loginOpen}
          reasonMessage={loginReason}
          pendingContestantId={pendingContestantIdForLogin}
          onClose={() => {
            setLoginOpen(false);
            setLoginReason(null);
            setPendingContestantIdForLogin(null);
          }}
        />

        <ProfileModal
          open={profileOpen}
          profile={profile}
          displayName={
            (session?.user?.user_metadata?.full_name as string | undefined) ||
            (session?.user?.user_metadata?.name as string | undefined) ||
            null
          }
          avatarUrl={
            (session?.user?.user_metadata?.avatar_url as string | undefined) ||
            null
          }
          fallbackEmail={session?.user?.email}
          userVote={userVote}
          contestants={contestants}
          onOpenAdmin={() => setAdminOpen(true)}
          onLogout={handleLogout}
          onClose={() => setProfileOpen(false)}
        />

        <AdminDashboardModal
          open={adminOpen}
          isAdmin={isAdmin}
          onClose={() => setAdminOpen(false)}
          onDataChanged={() => loadPublicData(true)}
        />

        <LegalModal activeTab={legalTab} onClose={() => setLegalTab(null)} />
      </div>
    </MotionConfig>
  );
}
