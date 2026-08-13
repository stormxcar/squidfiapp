import { useEffect, useMemo, useRef } from "react";
import { supabase } from "@/lib/supabase";

type RealtimeTable = { table: string; filter?: string };
export function useSupabaseRealtime(channelName: string | null, tables: RealtimeTable[], onChange: () => void) {
  const tableKey = useMemo(() => JSON.stringify(tables), [tables]);
  const generation = useRef(0);
  useEffect(() => {
    if (!channelName) return;
    const channelId = `${channelName}-${generation.current + 1}`;
    generation.current += 1;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    const refresh = () => { if (disposed) return; if (timer) clearTimeout(timer); timer = setTimeout(onChange, 220); };
    // Always use a fresh channel id. React Strict Mode can mount, clean up and
    // mount the same screen before removeChannel has finished asynchronously.
    // Reusing that name makes Supabase reject callbacks after subscribe().
    const channel = supabase.channel(channelId);
    for (const item of tables) channel.on("postgres_changes", { event: "*", schema: "public", table: item.table, ...(item.filter ? { filter: item.filter } : {}) }, refresh);
    void channel.subscribe();
    return () => { disposed = true; if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
    // tableKey keeps the subscription stable for literal arrays passed by screens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, onChange, tableKey]);
}
