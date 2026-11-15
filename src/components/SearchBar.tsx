import { useState, FormEvent } from 'react';
import { Search as SearchIcon, X, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Profile } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { timeAgo } from '@/lib/utils';

interface SearchBarProps {
  onNavigateProfile: (username: string) => void;
}

export function SearchBar({ onNavigateProfile }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSearch(value: string) {
    setQuery(value);
    if (value.trim().length < 1) {
      setResults([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    setOpen(true);

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .or(`full_name.ilike.%${value.trim()}%,username.ilike.%${value.trim()}%`)
      .limit(8);

    if (!error && data) {
      setResults(data as Profile[]);
    }
    setLoading(false);
  }

  function handleSelect(profile: Profile) {
    onNavigateProfile(profile.username);
    setQuery('');
    setResults([]);
    setOpen(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (results.length > 0) {
      handleSelect(results[0]);
    }
  }

  return (
    <div className="relative flex-1 max-w-xl">
      <form onSubmit={handleSubmit}>
        <div className="relative">
          <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            onFocus={() => query && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 200)}
            placeholder="Search Friendlist…"
            className="w-full pl-11 pr-10 py-2.5 rounded-full bg-slate-100 border border-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setOpen(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {open && (
        <div className="absolute top-full mt-2 w-full bg-white rounded-2xl shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/50 overflow-hidden z-50 animate-scale-in">
          {loading ? (
            <div className="p-4 flex items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" /> Searching…
            </div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-slate-400 text-sm">
              No people found for "{query}"
            </div>
          ) : (
            <ul className="py-2 max-h-96 overflow-y-auto">
              {results.map((profile) => (
                <li key={profile.id}>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(profile)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors text-left"
                  >
                    <Avatar name={profile.full_name} src={profile.avatar_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 text-sm truncate">
                        {profile.full_name}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        @{profile.username}
                      </div>
                    </div>
                    <div className="text-xs text-slate-400">
                      {timeAgo(profile.created_at)}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
