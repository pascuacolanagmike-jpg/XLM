import { useState, useCallback, useEffect } from 'react';
import { Home, MessageCircle, User as UserIcon, LogOut, Menu, X, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/ui/Avatar';
import { SearchBar } from '@/components/SearchBar';
import { FeedPage } from '@/components/FeedPage';
import { ProfilePage } from '@/components/ProfilePage';
import { ChatPage } from '@/components/ChatPage';
import { cn } from '@/lib/utils';

type View =
  | { name: 'feed' }
  | { name: 'chat' }
  | { name: 'profile'; username: string };

export function AppLayout() {
  const { user, profile, signOut } = useAuth();
  const [view, setView] = useState<View>({ name: 'feed' });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navigateProfile = useCallback((username: string) => {
    setView({ name: 'profile', username });
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const navigateFeed = useCallback(() => {
    setView({ name: 'feed' });
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const navigateChat = useCallback(() => {
    setView({ name: 'chat' });
    setSidebarOpen(false);
  }, []);

  async function handleStartChat(otherUserId: string) {
    if (!user) return;
    // Use the RPC to get or create a conversation, then navigate to chat.
    const { data: convId, error } = await supabase.rpc('get_or_create_conversation', {
      other_user: otherUserId,
    });

    if (error || !convId) {
      alert('Could not start a conversation. Please try again.');
      return;
    }
    navigateChat();
  }

  function handleSignOut() {
    signOut();
  }

  const navItems = [
    {
      label: 'Home',
      icon: Home,
      active: view.name === 'feed',
      onClick: navigateFeed,
    },
    {
      label: 'Messages',
      icon: MessageCircle,
      active: view.name === 'chat',
      onClick: navigateChat,
    },
    {
      label: 'Profile',
      icon: UserIcon,
      active: view.name === 'profile' && view.username === profile?.username,
      onClick: () => profile && navigateProfile(profile.username),
    },
  ];

  // Close sidebar on view change to mobile
  useEffect(() => {
    setSidebarOpen(false);
  }, [view]);

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Top header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/60">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
          {/* Mobile menu button */}
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Logo */}
          <button onClick={navigateFeed} className="flex items-center gap-2 flex-shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-extrabold text-slate-900 hidden sm:block">
              Friendlist
            </span>
          </button>

          {/* Search */}
          <SearchBar onNavigateProfile={navigateProfile} />

          {/* User menu (desktop) */}
          <div className="hidden lg:flex items-center gap-2 flex-shrink-0">
            {profile && (
              <button
                onClick={() => navigateProfile(profile.username)}
                className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full hover:bg-slate-100 transition-colors"
              >
                <Avatar name={profile.full_name} src={profile.avatar_url} size="xs" />
                <span className="text-sm font-semibold text-slate-700 max-w-[120px] truncate">
                  {profile.full_name.split(' ')[0]}
                </span>
              </button>
            )}
            <button
              onClick={handleSignOut}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              title="Sign out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto flex">
        {/* Sidebar — desktop */}
        <aside className="hidden lg:block w-64 flex-shrink-0 py-6 px-3 sticky top-16 h-[calc(100vh-4rem)]">
          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                onClick={item.onClick}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all',
                  item.active
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-slate-600 hover:bg-slate-200/60'
                )}
              >
                <item.icon className="w-6 h-6" />
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-auto pt-6 absolute bottom-6 left-3 right-3">
            {profile && (
              <button
                onClick={() => navigateProfile(profile.username)}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-200/60 transition-colors"
              >
                <Avatar name={profile.full_name} src={profile.avatar_url} size="sm" />
                <div className="min-w-0 flex-1 text-left">
                  <div className="text-sm font-semibold text-slate-800 truncate">
                    {profile.full_name}
                  </div>
                  <div className="text-xs text-slate-500 truncate">@{profile.username}</div>
                </div>
              </button>
            )}
            <button
              onClick={handleSignOut}
              className="w-full flex items-center gap-3 px-4 py-3 mt-1 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Sidebar — mobile drawer */}
        {sidebarOpen && (
          <div className="lg:hidden fixed inset-0 z-30">
            <div
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm animate-fade-in"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="absolute left-0 top-0 bottom-0 w-72 bg-white shadow-xl p-4 pt-20 animate-slide-in-right">
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.label}
                    onClick={item.onClick}
                    className={cn(
                      'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all',
                      item.active
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    <item.icon className="w-6 h-6" />
                    {item.label}
                  </button>
                ))}
              </nav>
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-4 py-3 mt-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                Sign out
              </button>
            </div>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 min-w-0">
          {view.name === 'feed' && <FeedPage onNavigateProfile={navigateProfile} />}
          {view.name === 'chat' && <ChatPage onNavigateProfile={navigateProfile} />}
          {view.name === 'profile' && (
            <ProfilePage
              key={view.username}
              username={view.username}
              onNavigateProfile={navigateProfile}
              onStartChat={handleStartChat}
            />
          )}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 flex items-center justify-around h-16 px-2">
        {navItems.map((item) => (
          <button
            key={item.label}
            onClick={item.onClick}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 px-4 py-2 rounded-lg transition-colors',
              item.active ? 'text-primary-600' : 'text-slate-500'
            )}
          >
            <item.icon className="w-6 h-6" />
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Spacer so content isn't hidden behind bottom nav on mobile */}
      <div className="lg:hidden h-16" />
    </div>
  );
}
