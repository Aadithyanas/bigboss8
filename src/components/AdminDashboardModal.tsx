import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  Users,
  Vote,
  X,
} from "lucide-react";
import {
  createContestant,
  deleteContestant,
  exportResultsCsv,
  fetchAdminDashboardData,
  updateAppSettings,
  updateContestant,
  uploadContestantPhoto,
} from "../services/votingService";
import {
  getContestantFallbackUrl,
  getContestantImagePosition,
  getContestantImageStyle,
} from "../lib/imageFraming";
import type { AdminContestantStat, AdminDashboardData } from "../types/database";

interface AdminDashboardModalProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

export function AdminDashboardModal({
  open,
  isAdmin,
  onClose,
  onDataChanged,
}: AdminDashboardModalProps) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit contestant form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [numberInput, setNumberInput] = useState("1");
  const [imageUrlInput, setImageUrlInput] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!open || !isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchAdminDashboardData();
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load admin dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [open, isAdmin]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3500);
  };

  const resetForm = () => {
    setEditingId(null);
    setNameInput("");
    const nextNum =
      data && data.contestants.length > 0
        ? Math.max(...data.contestants.map((c) => c.contestant_number)) + 1
        : 1;
    setNumberInput(String(nextNum));
    setImageUrlInput(null);
    setSelectedFile(null);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
  };

  const startEdit = (contestant: AdminContestantStat) => {
    setEditingId(contestant.id);
    setNameInput(contestant.name);
    setNumberInput(String(contestant.contestant_number));
    setImageUrlInput(contestant.image_url);
    setSelectedFile(null);
    setPreviewUrl(contestant.image_url);
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Image file must be 5 MB or less.");
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveContestant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = nameInput.trim();
    const parsedNum = Number.parseInt(numberInput, 10);

    if (!trimmedName) {
      setError("Contestant name is required.");
      return;
    }
    if (!Number.isFinite(parsedNum) || parsedNum < 1) {
      setError("Contestant number must be a positive integer.");
      return;
    }

    setBusyAction("save-contestant");
    try {
      let finalImageUrl = imageUrlInput;
      if (selectedFile) {
        finalImageUrl = await uploadContestantPhoto(selectedFile);
      }

      if (editingId) {
        await updateContestant(editingId, {
          name: trimmedName,
          contestant_number: parsedNum,
          image_url: finalImageUrl,
        });
        showToast("Contestant updated successfully.");
      } else {
        await createContestant({
          name: trimmedName,
          contestant_number: parsedNum,
          image_url: finalImageUrl,
          is_active: true,
        });
        showToast("Contestant added successfully.");
      }

      resetForm();
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save contestant."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSetting = async (
    key: "voting_enabled" | "results_public",
    value: boolean
  ) => {
    setBusyAction(key);
    setError(null);
    try {
      await updateAppSettings({ [key]: value });
      await loadDashboard();
      onDataChanged();
      showToast(
        key === "voting_enabled"
          ? `Voting is now ${value ? "OPEN" : "CLOSED"}.`
          : `Public results are now ${value ? "VISIBLE" : "HIDDEN"}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update poll settings."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleActive = async (contestant: AdminContestantStat) => {
    setBusyAction(`toggle-${contestant.id}`);
    setError(null);
    try {
      await updateContestant(contestant.id, {
        is_active: !contestant.is_active,
      });
      await loadDashboard();
      onDataChanged();
      showToast(
        `${contestant.name} ${!contestant.is_active ? "activated" : "deactivated"}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update contestant status."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyAction(`delete-${id}`);
    setError(null);
    try {
      await deleteContestant(id);
      if (editingId === id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      await loadDashboard();
      onDataChanged();
      showToast("Contestant deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete contestant."
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (!open || !isAdmin) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-3 backdrop-blur-md sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-dashboard-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-[#D4AF37]/30 bg-[#0d0d0d] shadow-2xl"
        >
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#131313] px-5 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E50914]/45 bg-[#E50914]/15">
                <ShieldCheck className="h-5 w-5 text-[#E50914]" />
              </div>
              <div>
                <h2
                  id="admin-dashboard-title"
                  className="font-display text-2xl tracking-wider text-white sm:text-3xl"
                >
                  ADMIN <span className="text-gold-metallic">CONTROL ROOM</span>
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Role-Verified Server-Enforced Console
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {data && (
                <button
                  type="button"
                  onClick={() => exportResultsCsv(data)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#F3E5AB] transition hover:bg-[#D4AF37]/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              )}

              <button
                type="button"
                onClick={loadDashboard}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#151515] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#D4AF37]/50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#D4AF37]" : ""}`}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close admin dashboard"
                className="rounded-xl border border-white/10 bg-[#181818] p-2 text-zinc-400 transition hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="space-y-8 p-5 sm:p-8">
            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#E50914]/50 bg-[#E50914]/15 px-4 py-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E50914]" />
                <span>{error}</span>
              </div>
            )}

            {toast && (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{toast}</span>
              </div>
            )}

            {loading && !data ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
              </div>
            ) : data ? (
              <>
                {/* KPI Cards + Global Controls */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Registered Voters</span>
                      <Users className="h-4 w-4 text-[#D4AF37]" />
                    </div>
                    <p className="mt-2 font-mono text-3xl font-extrabold text-white">
                      {data.total_registered_voters.toLocaleString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Total Votes Cast</span>
                      <Vote className="h-4 w-4 text-[#E50914]" />
                    </div>
                    <p className="mt-2 font-mono text-3xl font-extrabold text-[#F3E5AB]">
                      {data.total_votes.toLocaleString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Voting Lines</span>
                      {data.settings?.voting_enabled ? (
                        <Unlock className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Lock className="h-4 w-4 text-[#E50914]" />
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === "voting_enabled"}
                      onClick={() =>
                        handleToggleSetting(
                          "voting_enabled",
                          !data.settings?.voting_enabled
                        )
                      }
                      className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                        data.settings?.voting_enabled
                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                          : "bg-[#E50914]/20 text-red-200 ring-1 ring-[#E50914]/50 hover:bg-[#E50914]/30"
                      }`}
                    >
                      {busyAction === "voting_enabled" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : data.settings?.voting_enabled ? (
                        "Voting Open (Click to Close)"
                      ) : (
                        "Voting Closed (Click to Open)"
                      )}
                    </button>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Public Results</span>
                      {data.settings?.results_public ? (
                        <Eye className="h-4 w-4 text-[#D4AF37]" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-zinc-400" />
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === "results_public"}
                      onClick={() =>
                        handleToggleSetting(
                          "results_public",
                          !data.settings?.results_public
                        )
                      }
                      className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                        data.settings?.results_public
                          ? "bg-[#D4AF37]/20 text-[#F3E5AB] ring-1 ring-[#D4AF37]/45 hover:bg-[#D4AF37]/30"
                          : "bg-zinc-800 text-zinc-300 ring-1 ring-white/15 hover:bg-zinc-700"
                      }`}
                    >
                      {busyAction === "results_public" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : data.settings?.results_public ? (
                        "Public (Click to Hide)"
                      ) : (
                        "Hidden (Click to Show)"
                      )}
                    </button>
                  </div>
                </div>

                {/* Add / Edit Contestant + Contestant List */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Contestant Editor Form */}
                  <form
                    onSubmit={handleSaveContestant}
                    className="rounded-2xl border border-[#D4AF37]/25 bg-[#151515] p-5 lg:col-span-5"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="font-display text-2xl tracking-wider text-white">
                        {editingId ? "EDIT CONTESTANT" : "ADD CONTESTANT"}
                      </h3>
                      {editingId && (
                        <button
                          type="button"
                          onClick={resetForm}
                          className="text-xs font-semibold text-zinc-400 hover:text-white"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="admin-contestant-name"
                          className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-300"
                        >
                          Contestant Name
                        </label>
                        <input
                          id="admin-contestant-name"
                          type="text"
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          placeholder="Enter official finalist name"
                          maxLength={100}
                          className="w-full rounded-xl border border-white/15 bg-[#0c0c0c] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-contestant-number"
                          className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-300"
                        >
                          Contestant Number
                        </label>
                        <input
                          id="admin-contestant-number"
                          type="number"
                          min={1}
                          value={numberInput}
                          onChange={(e) => setNumberInput(e.target.value)}
                          className="w-full rounded-xl border border-white/15 bg-[#0c0c0c] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                          Contestant Photograph
                        </label>
                        <div className="flex items-center gap-4">
                          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0c0c0c]">
                            {previewUrl ? (
                              <img
                                src={previewUrl}
                                alt="Preview"
                                className="h-full w-full object-cover object-top"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] text-zinc-500">
                                No Photo
                              </div>
                            )}
                          </div>

                          <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4AF37]/45 bg-[#0c0c0c] px-4 py-3 text-xs font-semibold text-[#F3E5AB] transition hover:border-[#D4AF37] hover:bg-[#D4AF37]/10">
                            <Upload className="h-4 w-4" />
                            <span>
                              {selectedFile
                                ? selectedFile.name
                                : "Upload Image (Max 5MB)"}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              onChange={handleFileChange}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busyAction === "save-contestant"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F3E5AB] to-[#C89D28] px-4 py-3 text-xs font-extrabold uppercase tracking-[0.16em] text-black shadow-gold transition hover:brightness-110 disabled:opacity-60"
                      >
                        {busyAction === "save-contestant" ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Saving...
                          </>
                        ) : editingId ? (
                          "Save Changes"
                        ) : (
                          <>
                            <Plus className="h-4 w-4" />
                            Add Contestant
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Contestant Breakdown Table */}
                  <div className="rounded-2xl border border-white/10 bg-[#151515] p-5 lg:col-span-7">
                    <h3 className="mb-4 font-display text-2xl tracking-wider text-white">
                      CONTESTANT VOTE BREAKDOWN
                    </h3>

                    <div className="space-y-3">
                      {data.contestants.length === 0 ? (
                        <p className="py-6 text-center text-xs text-zinc-400">
                          No contestants yet. Add your first finalist on the
                          left.
                        </p>
                      ) : (
                        data.contestants.map((c) => (
                          <div
                            key={c.id}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                              c.is_active
                                ? "border-white/10 bg-[#0d0d0d]"
                                : "border-white/5 bg-[#0a0a0a] opacity-65"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black">
                                <img
                                  src={
                                    c.image_url ||
                                    getContestantFallbackUrl(c.contestant_number)
                                  }
                                  alt={c.name}
                                  style={getContestantImageStyle(c.image_url)}
                                  className={`h-full w-full object-cover ${getContestantImagePosition(
                                    c.image_url
                                  )}`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-[#D4AF37]">
                                    #{String(c.contestant_number).padStart(2, "0")}
                                  </span>
                                  <p className="truncate text-sm font-bold text-white">
                                    {c.name}
                                  </p>
                                  {!c.is_active && (
                                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                                      INACTIVE
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-mono text-xs text-zinc-400">
                                  {c.vote_count.toLocaleString()} votes (
                                  {Number(c.percentage).toFixed(1)}%)
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEdit(c)}
                                title="Edit contestant"
                                className="rounded-lg border border-white/10 bg-[#161616] p-2 text-zinc-300 transition hover:border-[#D4AF37]/50 hover:text-[#F3E5AB]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={busyAction === `toggle-${c.id}`}
                                onClick={() => handleToggleActive(c)}
                                className="rounded-lg border border-white/10 bg-[#161616] px-2.5 py-1.5 text-[11px] font-bold uppercase text-zinc-300 transition hover:border-[#D4AF37]/50"
                              >
                                {c.is_active ? "Deactivate" : "Activate"}
                              </button>

                              {confirmDeleteId === c.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyAction === `delete-${c.id}`}
                                    onClick={() => handleDelete(c.id)}
                                    className="rounded-lg bg-[#E50914] px-2.5 py-1.5 text-[11px] font-bold text-white"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg bg-zinc-800 px-2 py-1.5 text-[11px] text-zinc-300"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(c.id)}
                                  title="Delete contestant"
                                  className="rounded-lg border border-white/10 bg-[#161616] p-2 text-zinc-400 transition hover:border-[#E50914]/50 hover:text-[#E50914]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Recent Voting Activity Feed */}
                <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[#D4AF37]" />
                      <h3 className="font-display text-2xl tracking-wider text-white">
                        RECENT VOTING ACTIVITY
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-zinc-400">
                      Latest {data.recent_activity.length} votes
                    </span>
                  </div>

                  {data.recent_activity.length === 0 ? (
                    <p className="py-6 text-center text-xs text-zinc-400">
                      No votes have been recorded yet.
                    </p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#0c0c0c]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b border-white/10 bg-[#121212] font-mono uppercase text-zinc-400">
                          <tr>
                            <th className="px-4 py-3">Voter</th>
                            <th className="px-4 py-3">Contestant</th>
                            <th className="px-4 py-3 text-right">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {data.recent_activity.map((act) => (
                            <tr key={act.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2.5 font-mono text-zinc-300">
                                {act.voter_label}
                              </td>
                              <td className="px-4 py-2.5 font-medium text-white">
                                <span className="mr-1.5 font-mono text-[#D4AF37]">
                                  #{String(act.contestant_number).padStart(2, "0")}
                                </span>
                                {act.contestant_name}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-zinc-400">
                                {new Date(act.created_at).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
