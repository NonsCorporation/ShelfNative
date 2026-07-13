import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { CuratedList, listService } from '@/services/listService';

// Port of nons-library's ListContext.tsx — shared across the Library tab,
// the media detail screen, and the list detail screen.

interface ListContextValue {
  lists: CuratedList[];
  loading: boolean;
  refresh: () => Promise<void>;
  createList: (title: string, description?: string) => Promise<CuratedList>;
  updateList: (id: number, title: string, description?: string) => Promise<void>;
  deleteList: (id: number) => Promise<void>;
}

const ListContext = createContext<ListContextValue | undefined>(undefined);

export function ListProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [lists, setLists] = useState<CuratedList[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    setLists(await listService.listLists());
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    listService.listLists().then((ls) => {
      if (cancelled) return;
      setLists(ls);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const createList = useCallback(async (title: string, description?: string): Promise<CuratedList> => {
    const l = await listService.createList(title, description);
    setLists((prev) => [...prev, l]);
    return l;
  }, []);

  const updateList = useCallback(async (id: number, title: string, description?: string) => {
    await listService.updateList(id, title, description);
    setLists((prev) => prev.map((l) => (l.id === id ? { ...l, title, description } : l)));
  }, []);

  const deleteList = useCallback(async (id: number) => {
    await listService.deleteList(id);
    setLists((prev) => prev.filter((l) => l.id !== id));
  }, []);

  return (
    <ListContext.Provider value={{ lists, loading, refresh, createList, updateList, deleteList }}>
      {children}
    </ListContext.Provider>
  );
}

export function useLists(): ListContextValue {
  const ctx = useContext(ListContext);
  if (!ctx) throw new Error('useLists must be used within a ListProvider');
  return ctx;
}
