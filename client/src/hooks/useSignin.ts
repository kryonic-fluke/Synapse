import { useMutation } from "@tanstack/react-query";
import { FirebaseError } from "firebase/app";
import {
  signInWithProvider,
  type AuthProviderName,
} from "../services/firebase";
import { type UserCredential } from "firebase/auth";
import toast from "react-hot-toast";

interface UseSocialSignInOptions {
  onSuccess?: (data: UserCredential) => void;
  onError?: (error: FirebaseError) => void;
}

export const useSocialSignIn = (options?: UseSocialSignInOptions) => {
  return useMutation<UserCredential, FirebaseError, AuthProviderName>({
    mutationFn: signInWithProvider,
    onSuccess: (result) => {
      toast.success("Sign in successful");
      options?.onSuccess?.(result);
    },
    onError: (error) => {
      console.error("Mutation failed in useSocialSignIn hook:", error);
      options?.onError?.(error);
    },
  });
};
