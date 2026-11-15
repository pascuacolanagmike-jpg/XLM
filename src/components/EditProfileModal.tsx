import { useState, FormEvent } from 'react';
import { Loader2, X, Camera } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Profile } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';

interface EditProfileModalProps {
  profile: Profile;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
}

export function EditProfileModal({ profile, onClose, onSaved }: EditProfileModalProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? '');
  const [coverUrl, setCoverUrl] = useState(profile.cover_url ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const updates: Partial<Profile> = {
      full_name: fullName.trim() || profile.full_name,
      bio: bio.trim() || null,
      avatar_url: avatarUrl.trim() || null,
      cover_url: coverUrl.trim() || null,
    };

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', profile.id)
      .select('*')
      .single();

    setSaving(false);
    if (error) {
      setError('Could not save your profile. Please try again.');
      return;
    }
    onSaved(data as Profile);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl z-10">
          <h2 className="text-xl font-bold text-slate-900">Edit profile</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Cover preview */}
          <div className="relative h-32 rounded-xl bg-gradient-to-br from-primary-400 to-primary-700 overflow-hidden">
            {coverUrl && (
              <img src={coverUrl} alt="Cover" className="w-full h-full object-cover" />
            )}
          </div>
          <label className="block">
            <span className="text-sm font-medium text-slate-700 mb-1.5 block">Cover photo URL</span>
            <input
              type="url"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://…"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 transition-all"
            />
          </label>

          {/* Avatar preview */}
          <div className="flex items-center gap-4">
            <Avatar name={fullName} src={avatarUrl} size="xl" />
            <div className="flex-1">
              <label className="block">
                <span className="text-sm font-medium text-slate-700 mb-1.5 block flex items-center gap-1.5">
                  <Camera className="w-4 h-4" /> Profile photo URL
                </span>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://…"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 transition-all"
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700 mb-1.5 block">Full name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 transition-all"
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-slate-700 mb-1.5 block">Bio</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              placeholder="Tell people about yourself…"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 resize-none transition-all"
            />
          </label>

          {error && (
            <p className="text-rose-600 text-sm">{error}</p>
          )}

          <div className="flex gap-3 justify-end pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
