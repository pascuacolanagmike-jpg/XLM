/*
# Performance fixes: missing FK indexes + RLS initplan optimization

## Changes
1. Adds covering indexes for two unindexed foreign keys:
   - comments.author_id (comments_author_id_fkey)
   - messages.sender_id (messages_sender_id_fkey)
2. Replaces auth.uid() with (select auth.uid()) in all RLS policies so the
   value is cached once per query instead of re-evaluated per row. This is the
   Supabase-recommended optimization for RLS policies that call auth functions.
   All policies are dropped and recreated with the optimized form; behavior is
   identical, only the evaluation strategy changes.

## Security
No security model changes — same ownership checks, same roles, same grants.
*/

-- ========== missing FK indexes ==========
CREATE INDEX IF NOT EXISTS idx_comments_author ON comments(author_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);

-- ========== RLS initplan optimization: profiles ==========
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE
  TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

-- ========== posts ==========
DROP POLICY IF EXISTS "posts_insert_own" ON posts;
CREATE POLICY "posts_insert_own" ON posts FOR INSERT
  TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "posts_update_own" ON posts;
CREATE POLICY "posts_update_own" ON posts FOR UPDATE
  TO authenticated USING ((select auth.uid()) = author_id) WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "posts_delete_own" ON posts;
CREATE POLICY "posts_delete_own" ON posts FOR DELETE
  TO authenticated USING ((select auth.uid()) = author_id);

-- ========== comments ==========
DROP POLICY IF EXISTS "comments_insert_own" ON comments;
CREATE POLICY "comments_insert_own" ON comments FOR INSERT
  TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "comments_delete_own" ON comments;
CREATE POLICY "comments_delete_own" ON comments FOR DELETE
  TO authenticated USING ((select auth.uid()) = author_id);

-- ========== likes ==========
DROP POLICY IF EXISTS "likes_insert_own" ON likes;
CREATE POLICY "likes_insert_own" ON likes FOR INSERT
  TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "likes_delete_own" ON likes;
CREATE POLICY "likes_delete_own" ON likes FOR DELETE
  TO authenticated USING ((select auth.uid()) = user_id);

-- ========== follows ==========
DROP POLICY IF EXISTS "follows_insert_own" ON follows;
CREATE POLICY "follows_insert_own" ON follows FOR INSERT
  TO authenticated WITH CHECK ((select auth.uid()) = follower_id);

DROP POLICY IF EXISTS "follows_delete_own" ON follows;
CREATE POLICY "follows_delete_own" ON follows FOR DELETE
  TO authenticated USING ((select auth.uid()) = follower_id);

-- ========== conversations ==========
DROP POLICY IF EXISTS "conversations_select_participant" ON conversations;
CREATE POLICY "conversations_select_participant" ON conversations FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = conversations.id AND cp.user_id = (select auth.uid())
    )
  );

-- ========== conversation_participants ==========
DROP POLICY IF EXISTS "cp_select_participant" ON conversation_participants;
CREATE POLICY "cp_select_participant" ON conversation_participants FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM conversation_participants cp2
      WHERE cp2.conversation_id = conversation_participants.conversation_id
        AND cp2.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "cp_insert_self" ON conversation_participants;
CREATE POLICY "cp_insert_self" ON conversation_participants FOR INSERT
  TO authenticated WITH CHECK (user_id = (select auth.uid()));

-- ========== messages ==========
DROP POLICY IF EXISTS "messages_select_participant" ON messages;
CREATE POLICY "messages_select_participant" ON messages FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "messages_insert_participant" ON messages;
CREATE POLICY "messages_insert_participant" ON messages FOR INSERT
  TO authenticated WITH CHECK (
    sender_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = (select auth.uid())
    )
  );
