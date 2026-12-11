export type UserRole = "user" | "admin";

export interface Profile {
  id: string;
  phone: string | null;
  email: string | null;
  role: UserRole;
  created_at: string;
}

export interface Contestant {
  id: string;
  name: string;
  image_url: string | null;
  contestant_number: number;
  is_active: boolean;
  created_at: string;
}

export interface VoteRecord {
  id: string;
  user_id: string;
  contestant_id: string;
  created_at: string;
}

export interface AppSettings {
  id: number;
  voting_enabled: boolean;
  results_public: boolean;
  updated_at?: string;
}

export interface VotingResultItem {
  contestant_id: string;
  name: string;
  contestant_number: number;
  image_url: string | null;
  vote_count: number;
  percentage: number;
  rank: number;
}

export interface VotingResultsPayload {
  results_public: boolean;
  voting_enabled: boolean;
  total_votes: number;
  results: VotingResultItem[];
}

export interface CastVoteResponse {
  success: boolean;
  code:
    | "VOTE_RECORDED"
    | "VOTE_UPDATED"
    | "ALREADY_VOTED"
    | "VOTING_CLOSED"
    | "AUTH_REQUIRED"
    | "INVALID_CONTESTANT"
    | "RATE_LIMITED"
    | "CAPTCHA_REQUIRED"
    | "CAPTCHA_FAILED"
    | string;
  message: string;
  vote?: {
    id: string;
    contestant_id: string;
    created_at: string;
  };
}

export interface AdminContestantStat extends Contestant {
  vote_count: number;
  percentage: number;
}

export interface VotingActivityItem {
  id: string;
  created_at: string;
  contestant_id: string;
  contestant_name: string;
  contestant_number: number;
  voter_label: string;
}

export interface AdminDashboardData {
  total_registered_voters: number;
  total_votes: number;
  settings: AppSettings;
  contestants: AdminContestantStat[];
  recent_activity: VotingActivityItem[];
}
