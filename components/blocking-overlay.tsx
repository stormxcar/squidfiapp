import { useBlocking } from "@/data/blocking-context";
import { LoadingOverlay } from "@/components/loading-overlay";

export function BlockingOverlay() {
  const { isBlocking, message } = useBlocking();
  return <LoadingOverlay visible={isBlocking} message={message} detail="Mực đang hoàn tất thao tác." />;
}
