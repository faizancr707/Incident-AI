import { AlertCircle, LoaderCircle, Inbox } from "lucide-react";
import { EmptyState } from "./empty-state";

export function RequestState({
  loading,
  error,
  retry,
  empty,
}: {
  loading?: boolean;
  error?: unknown;
  retry?: () => void;
  empty?: string;
}) {
  if (loading)
    return (
      <p
        role="status"
        className="flex justify-center gap-2 items-center p-10 text-sm text-graphite-600"
      >
        <LoaderCircle className="size-4 animate-spin" />
        Loading…
      </p>
    );
  if (error)
    return (
      <EmptyState
        role="alert"
        icon={<AlertCircle />}
        title="Unable to load this view"
        description={
          error instanceof Error
            ? error.message
            : "The request failed. Check the API connection and try again."
        }
        actionLabel="Try again"
        onAction={retry}
      />
    );
  return (
    <EmptyState
      icon={<Inbox />}
      title="No records yet"
      description={empty || "Records will appear here as they arrive."}
    />
  );
}
