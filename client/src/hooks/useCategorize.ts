// src/hooks/useCategorize.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useParams } from "react-router-dom";
import { categorizeNodeAPI } from "../services/ai";
import { updateNodes } from "../api/canvas";
import type { Node } from "reactflow";
import toast from "react-hot-toast";

export const useCategorizeNodes = () => {
  const queryClient = useQueryClient();
  const { _id: canvasId } = useParams<{ _id: string }>();

  return useMutation({
    mutationFn: (nodesToCategorize: Node[]) =>
      categorizeNodeAPI(nodesToCategorize),

    onSuccess: async (categorizationResults) => {
      if (
        !canvasId ||
        !categorizationResults ||
        categorizationResults.length === 0
      )
        return;

     
      toast.success("Nodes categorized successfully");

      const updatePromises = categorizationResults.map((result) => {
        const updatePayload = { "data.category": result.category };
        return updateNodes(canvasId, result.nodeId, updatePayload);
      });

      await Promise.all(updatePromises);

      queryClient.invalidateQueries({ queryKey: ["canvasNodes", canvasId] });
    },

    onError: (error) => {
      const serverMessage =
        isAxiosError(error) && typeof error.response?.data?.message === "string"
          ? error.response.data.message
          : undefined;
      toast.error(serverMessage || "Failed to categorize nodes");

      console.error("An error occurred during categorization:", error);
    },
  });
};
