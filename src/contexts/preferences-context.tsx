import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

// Port of nons-library's PreferencesContext.tsx — which blocks show at the
// top of the feed. Web persists this to localStorage under 'nons_feed_blocks';
// there's no server-side preference to sync with, so this mirrors that with
// AsyncStorage under the same key (per-device, not per-account).

export type FeedBlock = 'progress' | 'challenge' | 'stats' | 'trending';
export const FEED_BLOCKS: FeedBlock[] = ['progress', 'challenge', 'stats', 'trending'];

const STORAGE_KEY = 'nons_feed_blocks';
const DEFAULT_FEED_BLOCKS: Record<FeedBlock, boolean> = {
  progress: true,
  challenge: true,
  stats: true,
  trending: true,
};

interface PreferencesContextValue {
  feedBlocks: Record<FeedBlock, boolean>;
  setFeedBlockVisible: (block: FeedBlock, value: boolean) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [feedBlocks, setFeedBlocks] = useState<Record<FeedBlock, boolean>>(DEFAULT_FEED_BLOCKS);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (cancelled || !raw) return;
      try {
        const stored = JSON.parse(raw) as Partial<Record<FeedBlock, boolean>>;
        setFeedBlocks((prev) => ({ ...prev, ...stored }));
      } catch {
        // corrupt/old value — keep defaults
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setFeedBlockVisible = useCallback((block: FeedBlock, value: boolean) => {
    setFeedBlocks((prev) => {
      const next = { ...prev, [block]: value };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return (
    <PreferencesContext.Provider value={{ feedBlocks, setFeedBlockVisible }}>{children}</PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within a PreferencesProvider');
  return ctx;
}
