import { useState, useEffect } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../services/firebase";

const PRESENCE_STALE_MS = 2 * 60 * 1000;

export const usePresence = (canvasId: string | undefined) => {
  const [activeNodeIds, setActiveNodeIds] = useState<Map<string, string>>(
    new Map()
  );

  useEffect(() => {
    if (!canvasId) {
      return;
    }

    const presenceCollectionRef = collection(
      db,
      "canvases",
      canvasId,
      "presence"
    );

    const unsubscribe = onSnapshot(
      presenceCollectionRef,
      (querySnapshot) => {
        const newPresenceMap = new Map<string, string>();
        const now = Date.now();

        querySnapshot.forEach((doc) => {
          const data = doc.data();
          const editorId = doc.id;
          const nodeId = data.editingNodeId as string | undefined;
          const updatedAt =
            typeof data.updatedAt === "number" ? data.updatedAt : now;

          if (nodeId && editorId && now - updatedAt < PRESENCE_STALE_MS) {
            newPresenceMap.set(nodeId, editorId);
          }
        });

        setActiveNodeIds(newPresenceMap);
      },
      (error) => {
        console.error("Presence listener error:", error);
      }
    );

    return () => unsubscribe();
  }, [canvasId]);

  return activeNodeIds;
};
