import { useEffect, useState, useCallback } from 'react';
import { Loader2, Calendar, MessageSquare, UserPlus, UserCheck, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Profile, Post } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PostCard } from '@/components/PostCard';
import { EditProfileModal } from '@/components/EditProfileModal';
import { cn } from '@/lib/utils';

interface ProfilePageProps {
  username: string;
  onNavigateProfile: (username: string) => void;
  onStartChat: (userId: string) => void;
}

export function ProfilePage({ username, onNavigateProfile, onStartChat }: ProfilePageProps) {
  const { user, profile: myProfile, refreshProfile } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [showEdit, setShowEdit] = useState(false);

  const isOwnProfile = user?.id === profile?.id;

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);

    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', username)
      .maybeSingle();

    if (profileError || !profileData) {
      setLoading(false);
      setError('We could not find this person.');
      return;
    }

    const p = profileData as Profile;
    setProfile(p);

    const [postsRes, followingRes, followersRes, isFollowingRes] = await Promise.all([
      supabase
        .from('posts')
        .select('*, author:profiles!posts_author_id_fkey(*), comments(*, author:profiles!comments_author_id_fkey(*)), likes(*)')
        .eq('author_id', p.id)
        .order('created_at', { ascending: false }),
      supabase.from('follows').select('id', { count: 'exact', head: true }).eq('follower_id', p.id),
      supabase.from('follows').select('id', { count: 'exact', head: true }).eq('following_id', p.id),
      user
        ? supabase
            .from('follows')
            .select('id')
            .eq('follower_id', user.id)
            .eq('following_id', p.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    setPosts(postsRes.data as Post[] ?? []);
    setFollowingCount(followingRes.count ?? 0);
    setFollowerCount(followersRes.count ?? 0);
    setIsFollowing(!!isFollowingRes.data);
    setLoading(false);
  }, [username, user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleToggleFollow() {
    if (!user || !profile || user.id === profile.id) return;
    setFollowLoading(true);

    if (isFollowing) {
      await supabase.from('follows').delete().match({
        follower_id: user.id,
        following_id: profile.id,
      });
      setIsFollowing(false);
      setFollowerCount((c) => Math.max(0, c - 1));
    } else {
      await supabase.from('follows').insert({
        follower_id: user.id,
        following_id: profile.id,
      });
      setIsFollowing(true);
      setFollowerCount((c) => c + 1);
    }
    setFollowLoading(false);
  }

  function handlePostDeleted(postId: string) {
    setPosts((p) => p.filter((post) => post.id !== postId));
  }

  function handleProfileSaved(updated: Profile) {
    setProfile(updated);
    setShowEdit(false);
    refreshProfile();
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 overflow-hidden">
          <div className="h-48 skeleton" />
          <div className="p-6">
            <div className="w-24 h-24 rounded-full skeleton -mt-16 mb-4 ring-4 ring-white" />
            <div className="w-40 h-6 rounded skeleton mb-2" />
            <div className="w-24 h-4 rounded skeleton" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <p className="text-slate-600 mb-4">{error}</p>
        <Button onClick={loadProfile} variant="secondary">
          <Loader2 className="w-4 h-4" /> Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* Profile header card */}
      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 overflow-hidden mb-5 animate-fade-in">
        {/* Cover */}
        <div className={cn('h-48 relative', !profile.cover_url && 'bg-gradient-to-br from-primary-400 via-primary-500 to-primary-700')}>
          {profile.cover_url && (
            <img src={profile.cover_url} alt="Cover" className="w-full h-full object-cover" />
          )}
        </div>

        <div className="px-6 pb-6">
          {/* Avatar + actions */}
          <div className="flex items-end justify-between -mt-16 mb-3">
            <Avatar
              name={profile.full_name}
              src={profile.avatar_url}
              size="2xl"
              className="ring-4 ring-white"
            />
            <div className="flex gap-2 mb-1">
              {isOwnProfile ? (
                <Button variant="outline" size="md" onClick={() => setShowEdit(true)}>
                  <Pencil className="w-4 h-4" /> Edit profile
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => onStartChat(profile.id)}
                  >
                    <MessageSquare className="w-4 h-4" /> Message
                  </Button>
                  <Button
                    variant={isFollowing ? 'secondary' : 'primary'}
                    size="md"
                    onClick={handleToggleFollow}
                    disabled={followLoading}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-4 h-4" /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" /> Follow
                      </>
                    )}
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Name + bio */}
          <h1 className="text-2xl font-extrabold text-slate-900">{profile.full_name}</h1>
          <p className="text-slate-500 text-sm">@{profile.username}</p>

          {profile.bio && (
            <p className="text-slate-700 mt-3 leading-relaxed">{profile.bio}</p>
          )}

          {/* Meta */}
          <div className="flex items-center gap-4 mt-3 text-sm text-slate-500">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              Joined {new Date(profile.created_at).toLocaleDateString('en', {
                month: 'long',
                year: 'numeric',
              })}
            </span>
          </div>

          {/* Stats */}
          <div className="flex gap-6 mt-4 pt-4 border-t border-slate-100">
            <div>
              <span className="font-bold text-slate-900">{posts.length}</span>{' '}
              <span className="text-slate-500 text-sm">
                {posts.length === 1 ? 'post' : 'posts'}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-900">{followingCount}</span>{' '}
              <span className="text-slate-500 text-sm">following</span>
            </div>
            <div>
              <span className="font-bold text-slate-900">{followerCount}</span>{' '}
              <span className="text-slate-500 text-sm">
                {followerCount === 1 ? 'follower' : 'followers'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Posts */}
      {posts.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-12 text-center">
          <h3 className="text-lg font-bold text-slate-900 mb-1">No posts yet</h3>
          <p className="text-slate-500 text-sm">
            {isOwnProfile
              ? 'Share your first post to get started.'
              : `${profile.full_name} hasn't posted anything yet.`}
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
        </div>
      )}

      {showEdit && myProfile && (
        <EditProfileModal
          profile={myProfile}
          onClose={() => setShowEdit(false)}
          onSaved={handleProfileSaved}
        />
      )}
    </div>
  );
}
