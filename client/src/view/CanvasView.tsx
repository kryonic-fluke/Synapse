import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactFlow, {
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  type OnEdgesChange,
  type NodeChange,
  type Node,
  type Connection,
  type Edge,
  useReactFlow,
} from "reactflow";
import { throttle } from "lodash";
import "reactflow/dist/style.css";
import { useParams } from "react-router-dom";
import { getAuth } from "firebase/auth";
import { Menu } from "@headlessui/react";
import { deleteObject, getStorage, ref } from "firebase/storage";
import toast from "react-hot-toast";

import { useCanvasNodes } from "../hooks/useCanvasNodes";
import { useCanvasEdges } from "../hooks/useCanvasEdges";
import {
  createEdge,
  createNode,
  deleteEdge as deleteEdgeApi,
  deleteNode as deleteNodeApi,
  updateNodes,
} from "../api/canvas";
import { EditableNode } from "../components/EditableNode";
import { usePresence } from "../hooks/usePresence";
import { ChecklistNode } from "../components/CheckListNode";
import { StickyNote } from "../components/StickyNodes";
import { ImageNode } from "../components/ImageNode";
import { useCategorizeNodes } from "../hooks/useCategorize";
import { useCanvasStats } from "../hooks/useCanvasStats";
import { SnapshotView } from "./Snapshotview";
import { ConfirmModal } from "../components/ConfirmModalProps";
import { Spinner } from "../components/Spinner";

export const CanvasView = () => {
  const {
    nodes: rawNodes,
    setNodes,
    isLoading: isNodesLoading,
  } = useCanvasNodes();
  const { edges, setEdges, isLoading: isEdgesLoading } = useCanvasEdges();
  const { _id: canvasId } = useParams<{ _id: string }>();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [itemsToDelete, setItemsToDelete] = useState<{
    nodes: Node[];
    edges: Edge[];
  } | null>(null);
  const stats = useCanvasStats();

  const { getNodes, fitView } = useReactFlow();
  const { mutate: categorize, isPending: isCategorizing } =
    useCategorizeNodes();

  const activePresenceMap = usePresence(canvasId);
  const currentUserId = getAuth().currentUser?.uid;

  const deletionMessage = useMemo(() => {
    if (!itemsToDelete) return "";

    const nodeCount = itemsToDelete.nodes.length;
    const edgeCount = itemsToDelete.edges.length;

    if (nodeCount > 0 && edgeCount > 0) {
      return `Are you sure you want to delete ${nodeCount} node(s) and ${edgeCount} edge(s)?`;
    }
    if (nodeCount > 0) {
      return `Are you sure you want to delete ${nodeCount} node(s)?`;
    }
    if (edgeCount > 0) {
      return `Are you sure you want to delete ${edgeCount} edge(s)?`;
    }

    return "Are you sure? This action cannot be undone.";
  }, [itemsToDelete]);

  const performDeletion = async () => {
    if (!itemsToDelete || !canvasId) return;

    const pending = itemsToDelete;
    setItemsToDelete(null);

    const toastId = toast.loading("Deleting selection...");
    try {
      const storage = getStorage();
      await Promise.all([
        ...pending.nodes.map(async (node) => {
          if (node.type === "image" && node.data?.path) {
            const imageRef = ref(storage, node.data.path);
            await deleteObject(imageRef).catch((err) => {
              console.warn(`Failed to delete image for node ${node.id}:`, err);
            });
          }
          return deleteNodeApi(canvasId, node.id);
        }),
        ...pending.edges.map((edge) => deleteEdgeApi(canvasId, edge.id)),
      ]);
      toast.success("Selection deleted!", { id: toastId });
    } catch (error) {
      console.error("Failed to delete selection:", error);
      toast.error("Failed to delete some items.", { id: toastId });
    }
  };

  const cancelDeletion = () => {
    setItemsToDelete(null);
  };

  const NodeChangeThrottle = useRef(
    throttle(
      (
        targetCanvasId: string,
        nodeId: string,
        position: { x: number; y: number }
      ) => {
        updateNodes(targetCanvasId, nodeId, { position }).catch((err) => {
          console.error("Throttled update failed:", err);
        });
      },
      50
    )
  ).current;

  const handleCategorizeClick = () => {
    const selectedNodes = getNodes().filter(
      (node) =>
        node.selected &&
        node.type &&
        ["sticky", "editableNode", "checklist"].includes(node.type)
    );

    if (selectedNodes.length > 0) {
      categorize(selectedNodes);
    } else {
      toast(
        "Select one or more text, sticky, or checklist nodes to categorize."
      );
    }
  };

  const handleNodeResize = useCallback(
    (nodeId: string, style: { width: number; height: number }) => {
      if (!canvasId || !nodeId) return;

      setNodes((prevNodes) =>
        prevNodes.map((node) =>
          node.id === nodeId
            ? { ...node, width: style.width, height: style.height }
            : node
        )
      );

      updateNodes(canvasId, nodeId, {
        width: style.width,
        height: style.height,
      }).catch((err) => {
        console.error(`Error resizing node ${nodeId}:`, err);
      });
    },
    [canvasId, setNodes]
  );

  const handleNodeDataChange = useCallback(
    (nodeId: string, updates: Record<string, unknown>) => {
      if (!nodeId || !canvasId) return;

      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          if (node.id !== nodeId) return node;
          return { ...node, data: { ...node.data, ...updates } };
        })
      );

      const dotUpdates = Object.fromEntries(
        Object.entries(updates).map(([key, value]) => [`data.${key}`, value])
      );

      updateNodes(canvasId, nodeId, dotUpdates).catch((err) => {
        console.error(`Failed to update node ${nodeId} in Firestore:`, err);
      });
    },
    [setNodes, canvasId]
  );

  const hydratedNodes = useMemo(() => {
    return rawNodes.map((node) => {
      const isBeingEdited = activePresenceMap.has(node.id);
      const editorId = activePresenceMap.get(node.id);

      return {
        ...node,
        data: {
          ...node.data,
          onDataChange: (updates: Record<string, unknown>) =>
            handleNodeDataChange(node.id, updates),
          onNodeResize: (style: { width: number; height: number }) =>
            handleNodeResize(node.id, style),
          isBeingEditedByAnotherUser:
            isBeingEdited && editorId !== currentUserId,
          canvasId,
        },
        style: { width: node.width ?? 200, height: node.height ?? 150 },
      };
    });
  }, [
    rawNodes,
    activePresenceMap,
    currentUserId,
    handleNodeDataChange,
    handleNodeResize,
    canvasId,
  ]);

  const nodeTypes = useMemo(
    () => ({
      editableNode: EditableNode,
      checklist: ChecklistNode,
      sticky: StickyNote,
      image: ImageNode,
    }),
    []
  );

  useEffect(() => {
    return () => {
      NodeChangeThrottle.cancel();
    };
  }, [NodeChangeThrottle]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (!canvasId) return;

      const removeChanges = changes.filter((change) => change.type === "remove");
      const otherChanges = changes.filter((change) => change.type !== "remove");

      if (removeChanges.length > 0) {
        const nodeIdsToDelete = new Set(removeChanges.map((c) => c.id));
        const nodesToDelete = rawNodes.filter((node) =>
          nodeIdsToDelete.has(node.id)
        );
        const connectedEdgesToDelete = edges.filter(
          (edge) =>
            nodeIdsToDelete.has(edge.source) || nodeIdsToDelete.has(edge.target)
        );

        setItemsToDelete({
          nodes: nodesToDelete,
          edges: connectedEdgesToDelete,
        });
      }

      if (otherChanges.length > 0) {
        setNodes((nds) => applyNodeChanges(otherChanges, nds));

        otherChanges.forEach((change) => {
          if (change.type === "position" && change.position) {
            NodeChangeThrottle(canvasId, change.id, change.position);

            if (change.dragging === false) {
              NodeChangeThrottle.flush();
              updateNodes(canvasId, change.id, {
                position: change.position,
              }).catch((err) =>
                console.error("Final position update failed:", err)
              );
            }
          }
        });
      }
    },
    [canvasId, setNodes, NodeChangeThrottle, edges, rawNodes]
  );

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      if (!canvasId) return;

      const removeChanges = changes.filter((change) => change.type === "remove");
      const otherChanges = changes.filter((change) => change.type !== "remove");

      if (removeChanges.length > 0) {
        const edgeIdsToDelete = new Set(removeChanges.map((c) => c.id));
        const edgesToDelete = edges.filter((edge) =>
          edgeIdsToDelete.has(edge.id)
        );

        setItemsToDelete((prev) => ({
          nodes: prev?.nodes || [],
          edges: [...(prev?.edges || []), ...edgesToDelete],
        }));
      }

      if (otherChanges.length > 0) {
        setEdges((eds) => applyEdgeChanges(otherChanges, eds));
      }
    },
    [canvasId, setEdges, edges]
  );

  const addNode = useCallback(
    (nodeType: "editableNode" | "checklist" | "sticky" | "image") => {
      if (!canvasId) return;
      const newNodeId = `node_${crypto.randomUUID()}`;
      let nodeData;

      switch (nodeType) {
        case "checklist":
          nodeData = {
            title: "New Checklist",
            items: [
              {
                id: `task_${crypto.randomUUID()}`,
                text: "First item",
                completed: false,
              },
            ],
            category: null,
          };
          break;
        case "image":
          nodeData = {
            url: "",
            category: null,
            path: "",
          };
          break;
        case "sticky":
          nodeData = {
            text: "",
            color: "yellow",
            category: null,
          };
          break;
        case "editableNode":
        default:
          nodeData = {
            label: "",
            category: null,
          };
          break;
      }

      const optimisticNode = {
        id: newNodeId,
        type: nodeType,
        position: { x: 250, y: 50 },
        width: 300,
        height: 200,
        data: nodeData,
      };

      setNodes((currentNodes) => [...currentNodes, optimisticNode]);

      createNode(canvasId, optimisticNode).catch((err) => {
        setNodes((nds) => nds.filter((n) => n.id !== optimisticNode.id));
        console.error("Failed to add node:", err);
        toast.error("Failed to create node.");
      });
    },
    [canvasId, setNodes]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!canvasId) return;
      createEdge(canvasId, connection).catch((err) => {
        console.error("Failed to create edge:", err);
        toast.error("Failed to connect nodes.");
      });
    },
    [canvasId]
  );

  if (isNodesLoading || isEdgesLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <Spinner size="lg" variant="primary" text="Loading Canvas..." />
      </div>
    );
  }

  return (
    <>
      <ConfirmModal
        isOpen={itemsToDelete !== null}
        title="Confirm Deletion"
        message={deletionMessage}
        onConfirm={performDeletion}
        onCancel={cancelDeletion}
        confirmText="Delete"
      />
      <div style={{ width: "100%", height: "100%" }} className="relative">
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10">
          <button
            type="button"
            onClick={handleCategorizeClick}
            disabled={isCategorizing}
            className="flex items-center justify-center gap-3 bg-blue-600 text-white font-semibold px-4 py-2 rounded-md shadow-lg hover:bg-blue-700 focus:outline-none disabled:bg-gray-400 disabled:cursor-not-allowed transition-all"
          >
            <p>{isCategorizing ? "Thinking..." : "Categorize"}</p>
            <img src="/img/ai.png" alt="" className="h-[1.8rem] w-[1.5rem]" />
          </button>
        </div>

        <div className="absolute top-2 right-6 z-10 flex gap-2">
          <button
            type="button"
            className="px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-700 focus:outline-none transition-all"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Open analytics snapshot"
          >
            <img src="/img/stats4.png" alt="" className="h-[1.8rem] w-[1.5rem]" />
          </button>
        </div>

        <div className="absolute top-2 left-4 z-10">
          <Menu as={Fragment}>
            <div className="relative inline-block text-left">
              <div>
                <Menu.Button className="bg-indigo-500 hover:bg-indigo-600 focus:outline-none justify-center w-full rounded-md border shadow-sm px-3 py-1 text-lg text-white font-semibold focus:ring-indigo-500 transition-all duration-300 ease-in-out">
                  +
                </Menu.Button>
              </div>

              <Menu.Items className="absolute left-0 mt-2 w-56 origin-top-left bg-gray-200 rounded-md divide-y divide-gray-100 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none transition-all duration-300 ease-in-out">
                <div className="px-1 py-1">
                  <Menu.Item>
                    {({ active }) => (
                      <button
                        type="button"
                        onClick={() => addNode("editableNode")}
                        className={`${
                          active ? "bg-indigo-500 text-white" : "text-gray-900"
                        } group flex rounded-md items-center w-full px-2 py-2 text-sm`}
                      >
                        Text Note
                      </button>
                    )}
                  </Menu.Item>
                  <Menu.Item>
                    {({ active }) => (
                      <button
                        type="button"
                        onClick={() => addNode("checklist")}
                        className={`${
                          active ? "bg-indigo-500 text-white" : "text-gray-900"
                        } group flex rounded-md items-center w-full px-2 py-2 text-sm`}
                      >
                        Checklist
                      </button>
                    )}
                  </Menu.Item>
                  <Menu.Item>
                    {({ active }) => (
                      <button
                        type="button"
                        onClick={() => addNode("sticky")}
                        className={`${
                          active ? "bg-indigo-500 text-white" : "text-gray-900"
                        } group flex rounded-md items-center w-full px-2 py-2 text-sm`}
                      >
                        Sticky Note
                      </button>
                    )}
                  </Menu.Item>
                  <Menu.Item>
                    {({ active }) => (
                      <button
                        type="button"
                        onClick={() => addNode("image")}
                        className={`${
                          active ? "bg-indigo-500 text-white" : "text-gray-900"
                        } group flex rounded-md items-center w-full px-2 py-2 text-sm`}
                      >
                        📸 Image/Gif
                      </button>
                    )}
                  </Menu.Item>
                </div>
              </Menu.Items>
            </div>
          </Menu>
        </div>

        <div
          className={`absolute top-0 right-0 h-full bg-white shadow-lg z-20 transition-all duration-300 ease-in-out ${
            isSidebarOpen ? "w-96 p-2" : "w-0"
          }`}
        >
          {isSidebarOpen && (
            <SnapshotView stats={stats} setIsSidebarOpen={setIsSidebarOpen} />
          )}
        </div>

        <ReactFlow
          nodes={hydratedNodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          onConnect={onConnect}
        >
          <Controls />
          <Background />
        </ReactFlow>

        <button
          type="button"
          onClick={() => fitView()}
          className="bg-black text-white p-2 rounded-md absolute bottom-2 right-2 hover:opacity-80 active:opacity-70"
        >
          Fit View
        </button>
      </div>
    </>
  );
};
