import axios from "axios";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type DocumentData,
  type FirestoreError,
  type UpdateData,
} from "firebase/firestore";
import type { Connection, Edge, Node } from "reactflow";
import { auth, db } from "../services/firebase";

interface NewCanvasData {
  name: string;
}

const apiBaseUrl = import.meta.env.VITE_API_URL;

export const createCanvasRequestAPI = async (canvasData: NewCanvasData) => {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error("No user signed in.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.post(`${apiBaseUrl}/canvases`, canvasData, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return response.data;
};

export const getCanvasesApi = async () => {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error("No user signed in.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.get(`${apiBaseUrl}/canvases`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return response.data;
};

export const deleteCanvasApi = async (_id: string) => {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error("No user signed in.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.delete(`${apiBaseUrl}/canvases/${_id}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return response.data;
};

export const getinviteLinkAPi = async (_id: string) => {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    throw new Error("No user signed in.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.get(`${apiBaseUrl}/canvases/${_id}/invite-link`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return response.data;
};

export const requestAccessApi = async (data: {
  _id: string;
  inviteToken: string;
}) => {
  const { _id, inviteToken } = data;
  const currentUser = getAuth().currentUser;

  if (!currentUser) {
    throw new Error("User must be logged in to request access.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.post(
    `${apiBaseUrl}/canvases/${_id}/request-access`,
    { inviteToken },
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return response.data;
};

export const approveRequestApi = async (data: {
  canvasId: string;
  userIdToApprove: string;
}) => {
  const { canvasId, userIdToApprove } = data;
  const currentUser = getAuth().currentUser;

  if (!currentUser) {
    throw new Error("You must be logged in to approve requests.");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.post(
    `${apiBaseUrl}/canvases/${canvasId}/approve-request`,
    { userIdToApprove },
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return response.data;
};

export const declineRequest = async (data: {
  canvasId: string;
  userIdToDecline: string;
}) => {
  const { canvasId, userIdToDecline } = data;
  const currentUser = getAuth().currentUser;

  if (!currentUser) {
    throw new Error("You must be logged in");
  }

  const idToken = await currentUser.getIdToken();
  const response = await axios.post(
    `${apiBaseUrl}/canvases/${canvasId}/decline-request`,
    { userIdToDecline },
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return response.data;
};

export const removeContributor = async (params: {
  canvasId: string;
  userId: string;
}) => {
  const { canvasId: _id, userId } = params;

  if (!auth.currentUser) {
    throw new Error("You must be logged in to perform this action.");
  }

  const idToken = await auth.currentUser.getIdToken();
  const response = await axios.delete(
    `${apiBaseUrl}/canvases/${_id}/contributors/${userId}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return response.data;
};

export interface PendingRequest {
  id: string;
  userName: string;
  userEmail: string;
  userPhotoURL?: string;
}

export const listenForPendingRequests = (
  canvasId: string,
  callback: (requests: PendingRequest[]) => void,
  onError?: (error: FirestoreError) => void
) => {
  const requestsCollectionRef = collection(
    db,
    "canvases",
    canvasId,
    "pendingRequests"
  );

  return onSnapshot(
    requestsCollectionRef,
    (querySnapshot) => {
      const pendingRequests: PendingRequest[] = [];
      querySnapshot.forEach((snapshotDoc) => {
        if (snapshotDoc.id !== "_init") {
          pendingRequests.push({
            id: snapshotDoc.id,
            ...snapshotDoc.data(),
          } as PendingRequest);
        }
      });
      callback(pendingRequests);
    },
    (error) => {
      console.error("Pending requests listener error:", error);
      onError?.(error);
    }
  );
};

export const listenForNodes = (
  _id: string,
  callback: (nodes: Node[]) => void,
  onError?: (error: FirestoreError) => void
) => {
  const nodeCollectionRef = collection(db, "canvases", _id, "nodes");

  return onSnapshot(
    nodeCollectionRef,
    (snapshot) => {
      const nodes: Node[] = [];
      snapshot.forEach((snapshotDoc) => {
        if (snapshotDoc.id === "_init") return;
        nodes.push({ id: snapshotDoc.id, ...snapshotDoc.data() } as Node);
      });
      callback(nodes);
    },
    (error) => {
      console.error("Nodes listener error:", error);
      onError?.(error);
    }
  );
};

export const listenForEdges = (
  _id: string,
  callback: (edges: Edge[]) => void,
  onError?: (error: FirestoreError) => void
) => {
  const edgeCollectionRef = collection(db, "canvases", _id, "edges");

  return onSnapshot(
    edgeCollectionRef,
    (snapshot) => {
      const edges: Edge[] = [];
      snapshot.forEach((snapshotDoc) => {
        if (snapshotDoc.id === "_init") return;
        edges.push({ id: snapshotDoc.id, ...snapshotDoc.data() } as Edge);
      });
      callback(edges);
    },
    (error) => {
      console.error("Edges listener error:", error);
      onError?.(error);
    }
  );
};

type NewNodeData = Partial<Node> & { id: string };

export const createNode = async (canvasId: string, newData: NewNodeData) => {
  if (!canvasId) {
    throw new Error("Canvas ID must be provided to create a node.");
  }

  try {
    const nodeDocRef = doc(db, "canvases", canvasId, "nodes", newData.id);
    await setDoc(nodeDocRef, newData);
    return nodeDocRef;
  } catch (error) {
    console.error("Error creating node:", error);
    throw error;
  }
};

export const updateNodes = async (
  canvasId: string | undefined,
  nodeId: string,
  dataToUpdate: UpdateData<DocumentData>
) => {
  if (!canvasId || !nodeId) {
    throw new Error("Canvas ID and Node ID must be provided for an update.");
  }

  const nodeDocRef = doc(db, "canvases", canvasId, "nodes", nodeId);

  try {
    await updateDoc(nodeDocRef, dataToUpdate);
  } catch (error) {
    console.error("Error updating node:", nodeId, error);
    throw error;
  }
};

export const createEdge = async (canvasId: string, connection: Connection) => {
  if (!canvasId || !connection.source || !connection.target) {
    throw new Error("Missing data for edge creation.");
  }

  const edgesCollectionRef = collection(db, "canvases", canvasId, "edges");
  await addDoc(edgesCollectionRef, {
    source: connection.source,
    target: connection.target,
  });
};

export const deleteNode = async (canvasId: string, nodeId: string) => {
  if (!canvasId || !nodeId) throw new Error("Missing IDs for node deletion.");
  const nodeDocRef = doc(db, "canvases", canvasId, "nodes", nodeId);
  await deleteDoc(nodeDocRef);
};

export const deleteEdge = async (canvasId: string, edgeId: string) => {
  if (!canvasId || !edgeId) throw new Error("Missing IDs for edge deletion.");
  const edgeDocRef = doc(db, "canvases", canvasId, "edges", edgeId);
  await deleteDoc(edgeDocRef);
};

export const setEditingPresence = async (
  canvasId: string,
  userId: string,
  nodeId: string
) => {
  if (!canvasId || !userId || !nodeId) {
    throw new Error("Missing IDs for setting editing presence.");
  }

  const presenceDocRef = doc(db, "canvases", canvasId, "presence", userId);
  await setDoc(presenceDocRef, {
    editingNodeId: nodeId,
    updatedAt: Date.now(),
  });
};

export const clearEditingPresence = async (canvasId: string, userId: string) => {
  if (!canvasId || !userId) {
    throw new Error("Missing canvasId or userId for clearing presence.");
  }

  const signalDoc = doc(db, "canvases", canvasId, "presence", userId);
  await deleteDoc(signalDoc);
};
