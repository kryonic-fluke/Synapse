import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { listenForNodes } from "../api/canvas";
import { type Node } from "reactflow";

export const useCanvasNodes = () => {
  const { _id: canvasId } = useParams<{ _id: string }>();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!canvasId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const unsubscribe = listenForNodes(
      canvasId,
      (newNodes: Node[]) => {
        setNodes(newNodes);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
        toast.error("Unable to sync canvas nodes.");
      }
    );

    return () => unsubscribe();
  }, [canvasId]);

  return { nodes, setNodes, isLoading };
};
