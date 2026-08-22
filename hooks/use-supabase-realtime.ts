import { useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "@/lib/supabase";

type RealtimeTable = { table: string; filter?: string };
export type RealtimeConnectionStatus = "disabled" | "connecting" | "connected" | "reconnecting" | "error";
export function useSupabaseRealtime(channelName: string | null, tables: RealtimeTable[], onChange: () => void) {
  const tableKey = useMemo(() => JSON.stringify(tables), [tables]);
  const generation = useRef(0);
  const callbackRef = useRef(onChange);
  const [status, setStatus] = useState<RealtimeConnectionStatus>(channelName ? "connecting" : "disabled");
  const [reconnectNonce, setReconnectNonce] = useState(0);
  useEffect(() => { callbackRef.current = onChange; }, [onChange]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active" || !channelName) return;
      supabase.realtime.connect();
      setReconnectNonce((value) => value + 1);
    });
    return () => subscription.remove();
  }, [channelName]);
  useEffect(() => {
    if (!channelName) { setStatus("disabled"); return; }
    const channelId = `${channelName}-${generation.current + 1}`;
    generation.current += 1;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    setStatus("connecting");
    const refresh = () => { if (disposed) return; if (timer) clearTimeout(timer); timer = setTimeout(() => callbackRef.current(), 280); };
    // Always use a fresh channel id. React Strict Mode can mount, clean up and
    // mount the same screen before removeChannel has finished asynchronously.
    // Reusing that name makes Supabase reject callbacks after subscribe().
    const channel = supabase.channel(channelId);
    for (const item of tables) channel.on("postgres_changes", { event: "*", schema: "public", table: item.table, ...(item.filter ? { filter: item.filter } : {}) }, refresh);
    void channel.subscribe((next) => {
      if (disposed) return;
      if (next === "SUBSCRIBED") setStatus("connected");
      else if (next === "TIMED_OUT" || next === "CLOSED") setStatus("reconnecting");
      else if (next === "CHANNEL_ERROR") setStatus("error");
    });
    return () => { disposed = true; if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
    // tableKey keeps the subscription stable for literal arrays passed by screens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, reconnectNonce, tableKey]);
  return status;
}
