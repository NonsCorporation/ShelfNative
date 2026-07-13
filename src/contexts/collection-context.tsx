import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { collectionService, Collection } from '@/services/collectionService';

// Port of nons-library's CollectionContext.tsx — shared across the Library
// tab and the media detail screen so creating/renaming/deleting a collection
// on one screen is immediately reflected on the other.

interface CollectionContextValue {
  collections: Collection[];
  loading: boolean;
  refresh: () => Promise<void>;
  createCollection: (name: string) => Promise<Collection>;
  renameCollection: (id: number, name: string) => Promise<void>;
  deleteCollection: (id: number) => Promise<void>;
}

const CollectionContext = createContext<CollectionContextValue | undefined>(undefined);

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    setCollections(await collectionService.listCollections());
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    collectionService.listCollections().then((cols) => {
      if (cancelled) return;
      setCollections(cols);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const createCollection = useCallback(async (name: string): Promise<Collection> => {
    const col = await collectionService.createCollection(name);
    setCollections((prev) => [...prev, col]);
    return col;
  }, []);

  const renameCollection = useCallback(async (id: number, name: string) => {
    await collectionService.renameCollection(id, name);
    setCollections((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
  }, []);

  const deleteCollection = useCallback(async (id: number) => {
    await collectionService.deleteCollection(id);
    setCollections((prev) => prev.filter((c) => c.id !== id));
  }, []);

  return (
    <CollectionContext.Provider value={{ collections, loading, refresh, createCollection, renameCollection, deleteCollection }}>
      {children}
    </CollectionContext.Provider>
  );
}

export function useCollections(): CollectionContextValue {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error('useCollections must be used within a CollectionProvider');
  return ctx;
}
