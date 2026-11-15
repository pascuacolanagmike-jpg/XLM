import { useEffect, useState, useCallback } from 'react';
import { Loader2, RefreshCw, Inbox } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Post } from '@/lib/types';
import { PostComposer } from '@/components/PostComposer';
import { PostCard } from '@/components/PostCard';
import { Button } from '@/components/ui/Button';

interface FeedPageProps {
  onNavigateProfile: (username: string) => void;
}

export function FeedPage({ onNavigateProfile }: FeedPageProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from('posts')
      .select(
        '*, author:profiles!posts_author_id_fkey(*), comments(*, author:profiles!comments_author_id_fkey(*)), likes(*)'
      )
      .order('created_at', { ascending: false })
      .limit(25);

    setLoading(false);
    if (error) {
      setError('Could not load posts. Please try again.');
      return;
    }
    setPosts(data as Post[]);
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  function handlePostCreated(post: Post) {
    setPosts((p) => [post, ...p]);
  }

  function handlePostDeleted(postId: string) {
    setPosts((p) => p.filter((post) => post.id !== postId));
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <PostComposer onPostCreated={handlePostCreated} />

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-4"
            >
              <div className="flex gap-3 mb-3">
                <div className="w-11 h-11 rounded-full skeleton" />
                <div className="flex-1 space-y-2">
                  <div className="w-32 h-4 rounded skeleton" />
                  <div className="w-24 h-3 rounded skeleton" />
                </div>
              </div>
              <div className="w-full h-4 rounded skeleton mb-2" />
              <div className="w-3/4 h-4 rounded skeleton" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-8 text-center">
          <p className="text-slate-600 mb-4">{error}</p>
          <Button onClick={loadPosts} variant="secondary">
            <RefreshCw className="w-4 h-4" /> Try again
          </Button>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-12 text-center">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Inbox className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">No posts yet</h3>
          <p className="text-slate-500 text-sm">
            Be the first to share something with the Friendlist community.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onNavigateProfile={onNavigateProfile}
              onPostDeleted={handlePostDeleted}
            />
          ))}
          {loading && (
            <div className="flex justify-center py-6">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
