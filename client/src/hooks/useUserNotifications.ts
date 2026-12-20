import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { collection, deleteDoc, doc, onSnapshot } from "firebase/firestore";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { db } from "../services/firebase";

interface UserNotification {
  type?: "request_approved" | "request_declined" | "canvas_deleted";
  canvasId?: string;
  canvasName?: string;
  message?: string;
  createdAt?: number;
}

export const useUserNotifications = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const processedIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      processedIds.current.clear();
      return;
    }

    const notificationsRef = collection(db, "users", uid, "notifications");

    const unsubscribe = onSnapshot(
      notificationsRef,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type !== "added") return;

          const notifId = change.doc.id;
          if (processedIds.current.has(notifId)) return;
          processedIds.current.add(notifId);

          const data = change.doc.data() as UserNotification;
          const message =
            data.message ||
            (data.type === "request_approved"
              ? `Your request to join "${data.canvasName || "a canvas"}" was approved!`
              : data.type === "canvas_deleted"
                ? `The canvas "${data.canvasName || "Untitled"}" was deleted by its owner.`
                : `Your request to join "${data.canvasName || "a canvas"}" was declined.`);

          if (data.type === "request_approved") {
            toast.success(message, { duration: 6000 });
            queryClient.invalidateQueries({ queryKey: ["canvases"] });
          } else if (data.type === "request_declined") {
            toast.error(message, { duration: 6000 });
          } else if (data.type === "canvas_deleted") {
            toast.error(message, { duration: 6000 });
            queryClient.invalidateQueries({ queryKey: ["canvases"] });
          }

          deleteDoc(doc(db, "users", uid, "notifications", notifId)).catch(
            (err) => {
              console.warn("Failed to clear notification:", err);
            }
          );
        });
      },
      (error) => {
        console.error("Notifications listener error:", error);
      }
    );

    return () => unsubscribe();
  }, [user?.uid, queryClient]);
};

export const NotificationListener = () => {
  useUserNotifications();
  return null;
};
