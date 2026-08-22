import { useEffect, useState } from "react";
import { LoadingOverlay } from "@/components/loading-overlay";
import { useFinance } from "@/data/finance-context";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";

/** Delays the modal by a few frames so fast refreshes do not flash. */
export function FinanceLoadingOverlay() {
  const { loading } = useFinance();
  const { session, loading: authLoading } = useAuth();
  const { isBlocking } = useBlocking();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (authLoading || !session || !loading || isBlocking) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), 180);
    return () => clearTimeout(timer);
  }, [authLoading, isBlocking, loading, session]);

  return <LoadingOverlay visible={visible} message="Đang tải dữ liệu…" detail="Mực đang đồng bộ các khoản thu chi." />;
}
