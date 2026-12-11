import { supabase } from "../lib/supabase";
import type {
  AdminDashboardData,
  AppSettings,
  CastVoteResponse,
  Contestant,
  Profile,
  VoteRecord,
  VotingResultsPayload,
} from "../types/database";

const CONTESTANTS_BUCKET = "contestants";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function fetchActiveContestants(): Promise<Contestant[]> {
  const { data, error } = await supabase
    .from("contestants")
    .select("id, name, image_url, contestant_number, is_active, created_at")
    .eq("is_active", true)
    .order("contestant_number", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as Contestant[];
}

export async function fetchAppSettings(): Promise<AppSettings> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("id, voting_enabled, results_public, updated_at")
    .eq("id", 1)
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as AppSettings;
}

let edgeFunctionUnavailable = false;
let inFlightVotePromise: Promise<CastVoteResponse> | null = null;
let inFlightResultsPromise: Promise<VotingResultsPayload> | null = null;

export async function fetchVotingResults(): Promise<VotingResultsPayload> {
  if (inFlightResultsPromise) {
    return inFlightResultsPromise;
  }

  inFlightResultsPromise = (async () => {
    const { data, error } = await supabase.rpc("get_voting_results");
    if (error) {
      throw new Error(error.message);
    }
    return data as VotingResultsPayload;
  })();

  try {
    return await inFlightResultsPromise;
  } finally {
    inFlightResultsPromise = null;
  }
}

export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, phone, email, role, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return (data as Profile | null) ?? null;
}

export async function fetchUserVote(userId: string): Promise<VoteRecord | null> {
  const { data, error } = await supabase
    .from("votes")
    .select("id, user_id, contestant_id, created_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return (data as VoteRecord | null) ?? null;
}

export async function submitVote(
  contestantId: string,
  captchaToken?: string
): Promise<CastVoteResponse> {
  if (inFlightVotePromise) {
    return inFlightVotePromise;
  }

  inFlightVotePromise = (async (): Promise<CastVoteResponse> => {
    // Attempt Edge Function first (adds IP burst protection + optional Turnstile check),
    // falling back to direct PostgreSQL RPC if the Edge Function is not deployed.
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return {
        success: false,
        code: "AUTH_REQUIRED",
        message: "Please log in to vote.",
      };
    }

    if (!edgeFunctionUnavailable) {
      try {
        const fnRes = await supabase.functions.invoke<CastVoteResponse>("cast-vote", {
          body: { contestant_id: contestantId, captcha_token: captchaToken },
        });

        if (fnRes.data && typeof fnRes.data.success === "boolean") {
          return fnRes.data;
        }

        if (fnRes.error) {
          const status = (fnRes.error as { context?: { status?: number } }).context
            ?.status;
          if (status === 404) {
            edgeFunctionUnavailable = true;
          } else if (status) {
            const body = (await (
              fnRes.error as { context?: Response }
            ).context?.json().catch(() => null)) as CastVoteResponse | null;
            if (body && typeof body.message === "string") {
              return body;
            }
          }
        }
      } catch {
        // Fall through to Postgres RPC when Edge Function endpoint is unreachable/undeployed
        edgeFunctionUnavailable = true;
      }
    }

    const { data, error } = await supabase.rpc("cast_vote", {
      p_contestant_id: contestantId,
    });

    if (error) {
      return {
        success: false,
        code: "VOTE_ERROR",
        message: error.message || "Unable to submit vote right now.",
      };
    }

    return data as CastVoteResponse;
  })();

  try {
    return await inFlightVotePromise;
  } finally {
    inFlightVotePromise = null;
  }
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  const { data, error } = await supabase.rpc("get_admin_dashboard_data");
  if (error) {
    throw new Error(error.message);
  }
  return data as AdminDashboardData;
}

export async function updateAppSettings(
  patch: Partial<Pick<AppSettings, "voting_enabled" | "results_public">>
): Promise<AppSettings> {
  const { data, error } = await supabase
    .from("app_settings")
    .update(patch)
    .eq("id", 1)
    .select("id, voting_enabled, results_public, updated_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as AppSettings;
}

export async function uploadContestantPhoto(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Only JPG, PNG, WebP, or GIF images are allowed.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image file size must be 5 MB or less.");
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext)
    ? ext
    : "jpg";
  const filePath = `contestant-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from(CONTESTANTS_BUCKET)
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = supabase.storage
    .from(CONTESTANTS_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

export async function createContestant(input: {
  name: string;
  contestant_number: number;
  image_url: string | null;
  is_active?: boolean;
}): Promise<Contestant> {
  const { data, error } = await supabase
    .from("contestants")
    .insert({
      name: input.name.trim(),
      contestant_number: input.contestant_number,
      image_url: input.image_url,
      is_active: input.is_active ?? true,
    })
    .select("id, name, image_url, contestant_number, is_active, created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Contestant;
}

export async function updateContestant(
  id: string,
  patch: Partial<Pick<Contestant, "name" | "contestant_number" | "image_url" | "is_active">>
): Promise<Contestant> {
  const cleanPatch = {
    ...patch,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
  };

  const { data, error } = await supabase
    .from("contestants")
    .update(cleanPatch)
    .eq("id", id)
    .select("id, name, image_url, contestant_number, is_active, created_at")
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Contestant;
}

export async function deleteContestant(id: string): Promise<void> {
  const { error } = await supabase.from("contestants").delete().eq("id", id);
  if (error) {
    throw new Error(error.message);
  }
}

export function exportResultsCsv(data: AdminDashboardData): void {
  const escapeCell = (value: string | number | boolean): string => {
    const str = String(value);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = [
    "Contestant Number",
    "Contestant Name",
    "Active",
    "Total Votes",
    "Vote Percentage (%)",
  ];

  const rows = data.contestants.map((c) => [
    escapeCell(c.contestant_number),
    escapeCell(c.name),
    escapeCell(c.is_active ? "Yes" : "No"),
    escapeCell(c.vote_count),
    escapeCell(c.percentage),
  ]);

  const summary = [
    [],
    ["Summary", "Value"],
    ["Total Registered Voters", escapeCell(data.total_registered_voters)],
    ["Total Votes Cast", escapeCell(data.total_votes)],
    ["Voting Enabled", escapeCell(data.settings?.voting_enabled ? "Yes" : "No")],
    ["Public Results Enabled", escapeCell(data.settings?.results_public ? "Yes" : "No")],
    ["Exported At (ISO)", escapeCell(new Date().toISOString())],
  ];

  const csvContent = [header, ...rows, ...summary]
    .map((line) => line.join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bbm8-fan-poll-results-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
