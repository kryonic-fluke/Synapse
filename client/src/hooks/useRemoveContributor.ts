import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { removeContributor } from "../api/canvas";

export const useRemoveContributor = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: { canvasId: string; userId: string }) =>
      removeContributor(params),
    onSuccess: () => {
      toast.success("Left canvas successfully");
      queryClient.invalidateQueries({ queryKey: ["canvases"] });
    },
    onError: (error) => {
      const message =
        isAxiosError(error) && typeof error.response?.data?.message === "string"
          ? error.response.data.message
          : "Failed to leave canvas";
      toast.error(message);
    },
  });
};
