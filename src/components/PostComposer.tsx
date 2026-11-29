import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Send, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Post } from '@/lib/types';

interface PostComposerProps {
  onPostCreated: (post: Post) => void;
}

export function PostComposer({ onPostCreated }: PostComposerProps) {
  const { profile, user } = useAuth();
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      alert('Please pick an image file.');
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      alert('Image must be under 5 MB.');
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  function clearFile() {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit() {
    const trimmed = content.trim();
    if ((!trimmed && !file) || !profile || !user) return;
    setLoading(true);

    let imageUrl: string | null = null;
    let uploadedPath: string | null = null;

    // 1. Upload the image first (if any)
    if (file) {
      setUploading(true);
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('post-images')
        .upload(path, file, { cacheControl: '3600', upsert: false });
      setUploading(false);

      if (uploadErr) {
        setLoading(false);
        alert(`Could not upload image: ${uploadErr.message}`);
        return;
      }
      uploadedPath = path;
      imageUrl = supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
    }

    // 2. Insert the post — only include image_url when we actually have one.
    //    Sending image_url: null breaks text posts if PostgREST's schema cache
    //    is stale about that column (the whole insert gets rejected).
    const insertPayload: Record<string, unknown> = { content: trimmed };
    if (imageUrl) insertPayload.image_url = imageUrl;

    const { data, error } = await supabase
      .from('posts')
      .insert(insertPayload)
      .select('*, author:profiles!posts_author_id_fkey(*)')
      .single();

    setLoading(false);

    // 3. Clean up orphaned file if the insert failed
    if (error) {
      if (uploadedPath) {
        await supabase.storage.from('post-images').remove([uploadedPath]);
      }
      alert(`Could not publish your post: ${error.message}`);
      return;
    }

    onPostCreated({ ...data, comments: [], likes: [] } as Post);
    setContent('');
    clearFile();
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

          {preview && (
            <div className="relative mt-3 inline-block">
              <img
                src={preview}
                alt="Preview"
                className="max-h-60 rounded-xl ring-1 ring-slate-200"
              />
              <button
                type="button"
                onClick={clearFile}
                className="absolute -top-2 -right-2 bg-white rounded-full shadow ring-1 ring-slate-200 p-1 text-slate-600 hover:text-rose-600"
                aria-label="Remove image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between mt-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePickFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || uploading}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-100 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ImagePlus className="w-5 h-5" />
              Photo
            </button>
            <Button
              onClick={handleSubmit}
              disabled={(!content.trim() && !file) || loading}
              size="md"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Post
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
