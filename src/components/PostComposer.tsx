import { useState } from 'react';
import { ImagePlus, Loader2, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Post } from '@/lib/types';

interface PostComposerProps {
  onPostCreated: (post: Post) => void;
}

export function PostComposer({ onPostCreated }: PostComposerProps) {
  const { profile } = useAuth();
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    const trimmed = content.trim();
    if (!trimmed || !profile) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('posts')
      .insert({ content: trimmed })
      .select('*, author:profiles!posts_author_id_fkey(*)')
      .single();

    setLoading(false);
    if (error) {
      alert('Could not publish your post. Please try again.');
      return;
    }
    onPostCreated({ ...data, comments: [], likes: [] } as Post);
    setContent('');
  }

  if (!profile) return null;

  return (
    <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-4">
      <div className="flex gap-3">
        <Avatar name={profile.full_name} src={profile.avatar_url} size="md" />
        <div className="flex-1">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`What's on your mind, ${profile.full_name.split(' ')[0]}?`}
            rows={content ? 3 : 1}
            className="w-full px-4 py-3 rounded-xl bg-slate-100 border border-transparent text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 resize-none transition-all"
          />
          <div className="flex items-center justify-between mt-3">
            <button
              type="button"
              disabled
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-400 text-sm font-medium cursor-not-allowed"
              title="Photo uploads coming soon"
            >
              <ImagePlus className="w-5 h-5" />
              Photo
            </button>
            <Button
              onClick={handleSubmit}
              disabled={!content.trim() || loading}
              size="md"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Post
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
