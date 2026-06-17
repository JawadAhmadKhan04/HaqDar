import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  HotkeyMapping,
  getHotkeys,
  saveHotkey,
  deleteHotkey,
} from "@/utils/hotkeyStorage";
import { useAuth } from "./AuthContext";
import { supabase } from "@/utils/supabase";

interface HotkeyContextType {
  hotkeys: HotkeyMapping[];
  getHotkeyForKey: (key: string) => HotkeyMapping | undefined;
  setHotkey: (mapping: HotkeyMapping) => Promise<void>;
  removeHotkey: (key: string) => Promise<void>;
  clearAll: () => Promise<void>;
  loading: boolean;
}

const HotkeyContext = createContext<HotkeyContextType | null>(null);

async function syncFromSupabase(deviceId: string): Promise<HotkeyMapping[] | null> {
  try {
    const { data } = await supabase
      .from("hotkey_mappings")
      .select("key, phone_number, label")
      .eq("device_id", deviceId);
    if (!data || data.length === 0) return null;
    return (data as any[]).map((row) => ({
      key: row.key as string,
      phoneNumber: row.phone_number as string,
      label: (row.label ?? "") as string,
    }));
  } catch {
    return null;
  }
}

async function upsertToSupabase(
  deviceId: string,
  mapping: HotkeyMapping
): Promise<void> {
  try {
    await supabase.from("hotkey_mappings").upsert(
      {
        device_id: deviceId,
        key: mapping.key,
        phone_number: mapping.phoneNumber,
        label: mapping.label,
      },
      { onConflict: "device_id,key" }
    );
  } catch { }
}

async function deleteFromSupabase(deviceId: string, key: string): Promise<void> {
  try {
    await supabase
      .from("hotkey_mappings")
      .delete()
      .eq("device_id", deviceId)
      .eq("key", key);
  } catch { }
}

export function HotkeyProvider({ children }: { children: React.ReactNode }) {
  const { deviceId } = useAuth();
  const [hotkeys, setHotkeys] = useState<HotkeyMapping[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHotkeys().then((data) => {
      setHotkeys(data);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!deviceId) return;
    syncFromSupabase(deviceId).then((remote) => {
      if (!remote) return;
      setHotkeys(remote);
      remote.forEach((m) => saveHotkey(m));
    });
  }, [deviceId]);

  const getHotkeyForKey = useCallback(
    (key: string) => hotkeys.find((h) => h.key === key),
    [hotkeys]
  );

  const setHotkey = useCallback(
    async (mapping: HotkeyMapping) => {
      await saveHotkey(mapping);
      setHotkeys((prev) => {
        const copy = prev.filter((h) => h.key !== mapping.key);
        return [...copy, mapping].sort((a, b) => a.key.localeCompare(b.key));
      });
      if (deviceId) {
        void upsertToSupabase(deviceId, mapping);
      }
    },
    [deviceId]
  );

  const removeHotkey = useCallback(
    async (key: string) => {
      await deleteHotkey(key);
      setHotkeys((prev) => prev.filter((h) => h.key !== key));
      if (deviceId) {
        void deleteFromSupabase(deviceId, key);
      }
    },
    [deviceId]
  );

  const clearAll = useCallback(async () => {
    // Local storage is already cleared by AsyncStorage.clear() in wipeAllData,
    // but we still need to reset in-memory state and remove from Supabase.
    setHotkeys([]);
    if (deviceId) {
      try {
        await supabase
          .from("hotkey_mappings")
          .delete()
          .eq("device_id", deviceId);
      } catch { }
    }
  }, [deviceId]);

  return (
    <HotkeyContext.Provider value={{ hotkeys, getHotkeyForKey, setHotkey, removeHotkey, clearAll, loading }}>
      {children}
    </HotkeyContext.Provider>
  );
}

export function useHotkeys() {
  const ctx = useContext(HotkeyContext);
  if (!ctx) throw new Error("useHotkeys must be used within HotkeyProvider");
  return ctx;
}
