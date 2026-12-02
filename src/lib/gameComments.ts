import { getSupabaseClient } from './supabase';
import { getScore, shouldFlag } from './chatSentiment';

// one comment row from game_comments
export interface GameComment {
  comment_id: number;
  author: string;
  body: string;
}

// gets every comment on one game, oldest first, flagged ones stay hidden
export async function getGameComments(gamePk: string): Promise<GameComment[]> {
  const { data, error } = await getSupabaseClient()
    .from('game_comments')
    .select('comment_id, author, body')
    .eq('game_pk', gamePk)
    .eq('flagged', false)
    .order('created_at');

  if (error) throw new Error(error.message);
  return data;
}

// posts one comment, then the database checks the lengths, returns true if the comment was flagged for review
export async function postGameComment(
  gamePk: string,
  author: string,
  body: string,
): Promise<boolean> {
  const flagged = shouldFlag(body);

  const { error } = await getSupabaseClient()
    .from('game_comments')
    .insert({
      game_pk: gamePk,
      author,
      body,
      sentiment_score: getScore(body),
      flagged,
    });

  if (error) throw new Error(error.message);
  return flagged;
}
