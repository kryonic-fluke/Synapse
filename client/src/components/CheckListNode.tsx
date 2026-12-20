import { debounce } from "lodash";
import React, { useState, useEffect, useMemo, useRef } from "react";
import type { NodeProps } from "reactflow";
import { Handle, Position, NodeResizer } from "reactflow";
import { getAuth } from "firebase/auth";
import { useParams } from "react-router-dom";
import { clearEditingPresence, setEditingPresence } from "../api/canvas";
import { getTagColor } from "../services/getTagColor";
import {
  connectionHandleClass,
  resizeHandleStyle,
  resizeLineStyle,
} from "./nodeStyle";

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface ChecklistNodeData {
  title: string;
  items: ChecklistItem[];
  height: number;
  width: number;
  category?: string | null;
  onDataChange: (updates: {
    title?: string;
    items?: ChecklistItem[];
  }) => void;
  onNodeResize?: (size: { width: number; height: number }) => void;
  isBeingEditedByAnotherUser?: boolean;
}

export const ChecklistNode: React.FC<NodeProps<ChecklistNodeData>> = ({
  id,
  data,
  selected,
}) => {
  const [title, setTitle] = useState(data.title ?? "Untitled Checklist");
  const [items, setItems] = useState<ChecklistItem[]>(data.items ?? []);
  const [isEditing, setIsEditing] = useState(false);
  const { onDataChange, onNodeResize } = data;
  const { _id: canvasId } = useParams<{ _id: string }>();
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const userId = getAuth().currentUser?.uid;

    if (isEditing && canvasId && userId) {
      setEditingPresence(canvasId, userId, id).catch((err) =>
        console.error("Failed to set presence:", err)
      );
      const heartbeat = window.setInterval(() => {
        setEditingPresence(canvasId, userId, id).catch(() => {});
      }, 45000);

      return () => {
        window.clearInterval(heartbeat);
        clearEditingPresence(canvasId, userId).catch((err) =>
          console.error("Failed to clear presence:", err)
        );
      };
    }
  }, [isEditing, canvasId, id]);

  const debouncedParentUpdate = useMemo(
    () =>
      debounce((updates: { title?: string; items?: ChecklistItem[] }) => {
        onDataChange(updates);
      }, 500),
    [onDataChange]
  );

  useEffect(() => {
    return () => {
      debouncedParentUpdate.cancel();
    };
  }, [debouncedParentUpdate]);

  useEffect(() => {
    if (!isEditing) {
      setTitle(data.title ?? "Untitled Checklist");
      setItems(data.items ?? []);
    }
  }, [data.title, data.items, isEditing]);

  useEffect(() => {
    if (isEditing && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditing]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    debouncedParentUpdate({ title: newTitle });
  };

  const handleItemTextChange = (itemId: string, newText: string) => {
    const newItems = items.map((item) =>
      item.id === itemId ? { ...item, text: newText } : item
    );
    setItems(newItems);
    debouncedParentUpdate({ items: newItems });
  };

  const handleToggleItem = (itemId: string) => {
    const newItems = items.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    setItems(newItems);
    debouncedParentUpdate({ items: newItems });
  };

  const handleAddItem = () => {
    const newItem: ChecklistItem = {
      id: `task_${crypto.randomUUID()}`,
      text: "",
      completed: false,
    };
    const newItems = [...items, newItem];
    setItems(newItems);
    debouncedParentUpdate({ items: newItems });
  };

  const handleEnterEditing = () => {
    if (!data.isBeingEditedByAnotherUser) {
      setIsEditing(true);
    }
  };

  const handleExitAndSave = () => {
    debouncedParentUpdate.flush();
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "INPUT") {
      handleExitAndSave();
    }
  };

  const handleRemoveItem = (itemId: string) => {
    const newItems = items.filter((item) => item.id !== itemId);
    setItems(newItems);
    debouncedParentUpdate({ items: newItems });
  };

  const completedCount = items.filter((item) => item.completed).length;
  const progressPct =
    items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
  const isBeingEditedByAnotherUser = data.isBeingEditedByAnotherUser ?? false;

  return (
    <div
      className={`relative flex flex-col rounded-xl bg-white border transition-shadow duration-200 select-none
        ${
          isEditing
            ? "border-blue-500 ring-2 ring-blue-500/20 shadow-lg"
            : isBeingEditedByAnotherUser
              ? "border-emerald-500 ring-2 ring-emerald-400/30 shadow-md"
              : selected
                ? "border-blue-500 shadow-lg"
                : "border-slate-200 shadow-sm hover:shadow-md"
        }
      `}
      onDoubleClick={handleEnterEditing}
      style={{
        width: data.width || "100%",
        height: data.height || "100%",
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          handleExitAndSave();
        }
      }}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={230}
        minHeight={170}
        handleStyle={resizeHandleStyle}
        lineStyle={resizeLineStyle}
        onResizeEnd={(_event, params) => {
          onNodeResize?.({ width: params.width, height: params.height });
        }}
      />
      <Handle
        type="target"
        position={Position.Top}
        className={connectionHandleClass}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className={connectionHandleClass}
      />

      <div className="px-3.5 pt-3 pb-2 border-b border-slate-100 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={title}
            ref={titleInputRef}
            onChange={handleTitleChange}
            disabled={!isEditing}
            className={`text-sm font-bold text-slate-900 bg-transparent outline-none flex-1 min-w-0 truncate ${
              isEditing
                ? "nodrag border-b border-blue-400 pb-0.5"
                : "cursor-default"
            }`}
            placeholder="Checklist title"
          />
          <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full flex-shrink-0">
            {completedCount}/{items.length}
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              progressPct === 100 ? "bg-emerald-500" : "bg-blue-500"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2 space-y-1.5">
        {items.map((item, index) => (
          <div
            key={item.id}
            className="flex items-center gap-2 group rounded-md px-1 py-0.5 hover:bg-slate-50"
          >
            <input
              type="checkbox"
              checked={item.completed}
              onChange={() => handleToggleItem(item.id)}
              className="nodrag h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 flex-shrink-0 cursor-pointer disabled:cursor-default"
              disabled={!isEditing}
            />

            <input
              type="text"
              value={item.text}
              onChange={(e) => handleItemTextChange(item.id, e.target.value)}
              className={`flex-1 min-w-0 text-sm outline-none bg-transparent ${
                isEditing ? "nodrag" : "cursor-default"
              } ${
                item.completed
                  ? "line-through text-slate-400"
                  : "text-slate-700"
              }`}
              placeholder={`Task #${index + 1}`}
              disabled={!isEditing}
            />

            {isEditing && (
              <button
                type="button"
                onClick={() => handleRemoveItem(item.id)}
                className="nodrag text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-500 transition-colors text-xs px-1"
                aria-label="Remove task"
              >
                ✕
              </button>
            )}
          </div>
        ))}

        {isEditing && (
          <button
            type="button"
            onClick={handleAddItem}
            className="nodrag mt-1 w-full text-left text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md px-2 py-1.5 transition-colors"
          >
            + Add task
          </button>
        )}
      </div>

      {(data.category || isBeingEditedByAnotherUser) && (
        <div className="px-3.5 pb-2.5 pt-1 flex items-center justify-between flex-shrink-0">
          <div>
            {data.category && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shadow-sm ${getTagColor(
                  data.category
                )}`}
                title={`Category: ${data.category}`}
              >
                {data.category}
              </span>
            )}
          </div>
          {isBeingEditedByAnotherUser && (
            <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Editing...
            </span>
          )}
        </div>
      )}
    </div>
  );
};
