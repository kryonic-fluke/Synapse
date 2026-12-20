import { useState, useEffect } from "react";
import { listenForPendingRequests, type PendingRequest } from "../api/canvas";

export const usePendingRequests = (
  _id: string | undefined,
  enabled: boolean = true
) => {
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!_id || !enabled) {
      setRequests([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const unsubscribe = listenForPendingRequests(
      _id,
      (newRequests) => {
        setRequests(newRequests);
        setIsLoading(false);
      },
      () => {
        setRequests([]);
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [_id, enabled]);

  return { requests, data: requests, isLoading };
};
