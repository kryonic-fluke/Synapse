import axios from "axios";
import { getAuth } from "firebase/auth";

const apiBaseUrl = import.meta.env.VITE_API_URL;

export const userBackEndSyncData = async () => {
  const auth = getAuth();
  if (!auth.currentUser) {
    throw new Error("No user signed in.");
  }

  const idToken = await auth.currentUser.getIdToken();
  const response = await axios.post(
    `${apiBaseUrl}/users`,
    {},
    {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );
  return response.data;
};
