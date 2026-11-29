import { useState, useCallback } from 'react';
import { Heart, MessageCircle, Send, Trash2, MoreHorizontal, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ToneBadge } from '@/components/ToneBadge';
import { useToneAnalysis } from '@/hooks/useToneAnalysis';
import { Post, Comment, Profile } from '@/lib/types';
import { timeAgo, cn } from '@/lib/utils';

interface PostCardProps {
  post: Post;
  onNavigateProfile: (username: string) => void;
  onPostDeleted: (postId: string) => void;
}

export function PostCard({ post, onNavigateProfile, onPostDeleted }: PostCardProps) {
  const { user, profile } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>(post.comments ?? []);
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [liked, setLiked] = useState(
    (post.likes ?? []).some((l) => l.user_id === user?.id)
  );
  const [likeCount, setLikeCount] = useState((post.likes ?? []).length);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { result: toneResult, status: toneStatus, debouncedAnalyze, reset: resetTone } = useToneAnalysis();

  const isOwnPost = user?.id === post.author_id;
  const author = post.author;

  const toggleLike = useCallback(async () => {
    if (!user) return;
    if (liked) {
      setLiked(false);
      setLikeCount((c) => c - 1);
      await supabase.from('likes').delete().match({ post_id: post.id, user_id: user.id });
    } else {
      setLiked(true);
      setLikeCount((c) => c + 1);
      setLikeAnimating(true);
      setTimeout(() => setLikeAnimating(false), 300);
      await supabase.from('likes').insert({ post_id: post.id, user_id: user.id });
    }
  }, [liked, user, post.id]);

  async function loadComments() {
    setCommentsLoading(true);
    const { data } = await supabase
      .from('comments')
      .select('*, author:profiles!comments_author_id_fkey(*)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: true });
    setCommentsLoading(false);
    if (data) setComments(data as Comment[]);
  }

  async function handleAddComment() {
    const trimmed = commentText.trim();
    if (!trimmed || !user) return;

    // Moderation gate: if the tone analysis flagged the comment as offensive,
    // ask the user to confirm before posting.
    if (toneResult?.isOffensive) {
      const proceed = confirm(
        'Warning: This comment has been flagged as potentially offensive or toxic. Are you sure you want to post it?'
      );
      if (!proceed) return;
    }

    setCommentLoading(true);

    const { data, error } = await supabase
      .from('comments')
      .insert({ post_id: post.id, content: trimmed })
      .select('*, author:profiles!comments_author_id_fkey(*)')
      .single();

    setCommentLoading(false);
    if (error) {
      alert('Could not add your comment. Please try again.');
      return;
    }
    setComments((c) => [...c, data as Comment]);
    setCommentText('');
    resetTone();
  }

  async function handleDeleteComment(commentId: string) {
    setComments((c) => c.filter((cm) => cm.id !== commentId));
    await supabase.from('comments').delete().eq('id', commentId);
  }

  async function handleDeletePost() {
    setMenuOpen(false);
    if (!confirm('Delete this post? This cannot be undone.')) return;
    setDeleting(true);
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    setDeleting(false);
    if (error) {
      alert('Could not delete the post. Please try again.');
      return;
    }
    onPostDeleted(post.id);
  }

  function toggleComments() {
    if (!showComments && comments.length === 0 && (post.comments?.length ?? 0) === 0) {
      setShowComments(true);
      return;
    }
    if (!showComments) {
      loadComments();
    }
    setShowComments((s) => !s);
  }

  if (!author) return null;

  return (
    <article className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between p-4">
        <button
          onClick={() => onNavigateProfile(author.username)}
          className="flex items-center gap-3 group"
        >
          <Avatar name={author.full_name} src={author.avatar_url} size="md" />
          <div className="text-left">
            <div className="font-semibold text-slate-900 text-sm group-hover:underline">
              {author.full_name}
            </div>
            <div className="text-xs text-slate-500">
              @{author.username} · {timeAgo(post.created_at)}
            </div>
          </div>
        </button>

        {isOwnPost && (
          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-lg ring-1 ring-slate-200 py-1 z-20 animate-scale-in">
                <button
                  onClick={handleDeletePost}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  {deleting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  Delete post
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Content (only if there is text) */}
      {post.content && (
        <div className="px-4 pb-3">
          <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">{post.content}</p>
        </div>
      )}

      {/* Image attachment */}
      {post.image_url && (
        <div className="px-4 pb-3">
          <img
            src={post.image_url}
            alt="Post attachment"
            className="w-full rounded-xl ring-1 ring-slate-200/60 object-cover max-h-[500px]"
            loading="lazy"
          />
        </div>
      )}

      {/* Stats bar */}
      {(likeCount > 0 || comments.length > 0) && (
        <div className="px-4 py-2 flex items-center justify-between text-xs text-slate-500 border-b border-slate-100">
          {likeCount > 0 ? (
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-rose-500 flex items-center justify-center">
                <Heart className="w-2.5 h-2.5 text-white fill-white" />
              </span>
              {likeCount} {likeCount === 1 ? 'like' : 'likes'}
            </span>
          ) : (
            <span />
          )}
          {comments.length > 0 && (
            <button onClick={toggleComments} className="hover:underline">
              {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
            </button>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center px-2 py-1">
        <button
          onClick={toggleLike}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-colors',
            liked
              ? 'text-rose-600 hover:bg-rose-50'
              : 'text-slate-600 hover:bg-slate-100'
          )}
        >
          <Heart
            className={cn('w-5 h-5', liked && 'fill-rose-500', likeAnimating && 'animate-pop')}
          />
          Like
        </button>
        <button
          onClick={toggleComments}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <MessageCircle className="w-5 h-5" />
          Comment
        </button>
      </div>

      {/* Comments section */}
      {showComments && (
        <div className="border-t border-slate-100 p-4 space-y-3 animate-fade-in">
          {commentsLoading && (
            <div className="flex items-center justify-center py-2">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          )}
          {comments.map((comment) => (
            <CommentRow
              key={comment.id}
              comment={comment}
              isOwn={user?.id === comment.author_id}
              onNavigateProfile={onNavigateProfile}
              onDelete={() => handleDeleteComment(comment.id)}
            />
          ))}

          {/* Add comment */}
          {profile && (
            <div className="flex gap-2 pt-1">
              <Avatar name={profile.full_name} src={profile.avatar_url} size="xs" />
              <div className="flex-1 flex flex-col gap-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      debouncedAnalyze(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleAddComment();
                      }
                    }}
                    placeholder="Write a comment…"
                    className="flex-1 px-4 py-2 rounded-full bg-slate-100 border border-transparent text-sm placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all"
                  />
                  <Button
                    onClick={handleAddComment}
                    disabled={!commentText.trim() || commentLoading}
                    size="sm"
                    variant="primary"
                    className="rounded-full !px-3"
                  >
                    {commentLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <div className="pl-1 min-h-[24px] flex items-center">
                  <ToneBadge status={toneStatus} result={toneResult} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function CommentRow({
  comment,
  isOwn,
  onNavigateProfile,
  onDelete,
}: {
  comment: Comment;
  isOwn: boolean;
  onNavigateProfile: (username: string) => void;
  onDelete: () => void;
}) {
  const author: Profile | undefined = comment.author;
  if (!author) return null;

  return (
    <div className="flex gap-2">
      <button onClick={() => onNavigateProfile(author.username)}>
        <Avatar name={author.full_name} src={author.avatar_url} size="xs" />
      </button>
      <div className="flex-1 group">
        <div className="bg-slate-100 rounded-2xl px-3 py-2 inline-block max-w-full">
          <button
            onClick={() => onNavigateProfile(author.username)}
            className="font-semibold text-slate-900 text-sm hover:underline block"
          >
            {author.full_name}
          </button>
          <p className="text-slate-800 text-sm leading-snug">{comment.content}</p>
        </div>
        <div className="flex items-center gap-3 mt-0.5 ml-1 text-xs text-slate-400">
          <span>{timeAgo(comment.created_at)}</span>
          {isOwn && (
            <button
              onClick={onDelete}
              className="text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
