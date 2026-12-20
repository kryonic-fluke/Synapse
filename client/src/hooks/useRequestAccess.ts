import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { requestAccessApi } from "../api/canvas";
import { isAxiosError } from "axios";
import toast from "react-hot-toast";

export const useRequestAccess = () => {
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (data: { _id: string; inviteToken: string }) => {
      return requestAccessApi(data);
    },
    onSuccess: () => {
      toast.success("Request sent!");
      navigate("/app");
    },
    onError: (error) => {
      let errorMessage = "Failed to request access.";

      if (isAxiosError(error)) {
        if (typeof error.response?.data?.message === "string") {
          errorMessage = error.response.data.message;
        } else if (error.message) {
          errorMessage = error.message;
        }
      }

      console.error("Request access failed:", errorMessage);
      toast.error(errorMessage);
    },
  });
};
