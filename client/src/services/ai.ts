import axios from "axios";
import { getAuth } from "firebase/auth";
import type { Node } from "reactflow";
import type { ChecklistItem } from "../components/CheckListNode";

const apiBaseUrl = import.meta.env.VITE_API_URL;

const getNodeText = (node: Node): string => {
  if (node.type === "sticky") return node.data.text || "";
  if (node.type === "editableNode") return node.data.label || "";
  if (node.type === "checklist") {
    const title = node.data.title || "";
    const itemsText = (node.data.items || [])
      .map((item: ChecklistItem) => item.text)
      .join(", ");
    return `${title}: ${itemsText}`;
  }
  return "";
};

export async function categorizeNodeAPI(nodesToCategorize: Node[]) {
  const validNodes = nodesToCategorize.filter(
    (node) => getNodeText(node).trim() !== ""
  );

  if (validNodes.length === 0) {
    return [];
  }

  const currentUser = getAuth().currentUser;

  if (!currentUser) {
    throw new Error("You must be signed in to categorize nodes.");
  }

  const idToken = await currentUser.getIdToken();
  const items = validNodes.map((node) => ({
    id: node.id,
    text: getNodeText(node),
  }));

  const response = await axios.post(
    `${apiBaseUrl}/ai/categorize`,
    { items },
    { headers: { Authorization: `Bearer ${idToken}` } }
  );

  return response.data as { nodeId: string; category: string | null }[];
}
