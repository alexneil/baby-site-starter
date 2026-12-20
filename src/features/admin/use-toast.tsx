import { useCallback, useState } from "react";

/** Short-lived status message shared by every admin panel. */
export function useToast() {
  const [message, setMessage] = useState("");
  const toast = useCallback((next: string) => setMessage(next), []);
  const view = message ? (
    <div className="toast" role="status" onAnimationEnd={() => setMessage("")}>
      {message}
    </div>
  ) : null;
  return { toast, view };
}
