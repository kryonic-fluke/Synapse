import axios, { isAxiosError } from "axios";
import { getAuth } from "firebase/auth";
import type { CanvasStats } from "../hooks/useCanvasStats";

export interface ProjectAnalysis {
  summary: string | undefined;
  strengths: string[] | undefined;
  risks: string[] | undefined;
  suggestions: string[] | undefined;
}

const apiBaseUrl = import.meta.env.VITE_API_URL;

export const Analysis = async (
  stats: CanvasStats | undefined
): Promise<ProjectAnalysis> => {
  const currentUser = getAuth().currentUser;

  if (!currentUser) {
    throw new Error("You must be signed in to request a project analysis.");
  }

  try {
    const idToken = await currentUser.getIdToken();

    const response = await axios.post(
      `${apiBaseUrl}/ai/analyze`,
      { stats },
      { headers: { Authorization: `Bearer ${idToken}` } }
    );

    return response.data as ProjectAnalysis;
  } catch (error) {
    console.error("Error fetching AI project analysis:", error);
    const serverMessage =
      isAxiosError(error) && typeof error.response?.data?.message === "string"
        ? error.response.data.message
        : undefined;

    throw new Error(
      serverMessage || "Failed to get analysis from AI. Please try again."
    );
  }
};
