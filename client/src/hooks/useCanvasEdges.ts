import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { listenForEdges } from "../api/canvas";
import { type Edge } from "reactflow";

export const useCanvasEdges = () => {
  const { _id: canvasId } = useParams<{ _id: string }>();
  const [edges, setEdges] = useState<Edge[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!canvasId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const unsubscribe = listenForEdges(
      canvasId,
      (newEdges: Edge[]) => {
        setEdges(newEdges);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
        toast.error("Unable to sync canvas connections.");
      }
    );

    return () => unsubscribe();
  }, [canvasId]);

  return { edges, setEdges, isLoading };
};
