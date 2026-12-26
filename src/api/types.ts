export interface User { id: number; username: string; created_at: string }
export interface Tokens { access_token: string; refresh_token: string; token_type: string; expires_in: number }
export interface Progress {
  current_level: number;
  score: number;
  best_score: number;
  achievements: string[];
  version: number;
  updated_at: string;
}
export interface ProgressInput {
  current_level: number;
  score: number;
  achievements: string[];
  expected_version: number;
}
export interface LeaderboardEntry {
  rank: number;
  username: string;
  best_score: number;
  current_level: number;
  achievements_count: number;
}
