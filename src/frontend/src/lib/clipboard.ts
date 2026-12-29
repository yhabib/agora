import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export async function copyText(text: string, label = "Copied to clipboard"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
    return true;
  } catch {
    toast.error("Couldn't access the clipboard");
    return false;
  }
}

/** Copy with a transient `copied` flag for inline check-mark feedback. */
export function useCopy(timeout = 1400): [boolean, (text: string, label?: string) => void] {
  const [copied, setCopied] = useState(false);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(t.current), []);
  const copy = useCallback(
    (text: string, label?: string) => {
      void navigator.clipboard.writeText(text).then(
        () => {
          setCopied(true);
          if (label) toast.success(label);
          window.clearTimeout(t.current);
          t.current = window.setTimeout(() => setCopied(false), timeout);
        },
        () => toast.error("Couldn't access the clipboard"),
      );
    },
    [timeout],
  );
  return [copied, copy];
}
