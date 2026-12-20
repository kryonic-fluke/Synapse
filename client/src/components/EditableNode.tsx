import { memo, useState, useEffect, useRef } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "reactflow";
import { useParams } from "react-router-dom";
import { getAuth } from "firebase/auth";
import { setEditingPresence, clearEditingPresence } from "../api/canvas";
import { getTagColor } from "../services/getTagColor";
import {
  connectionHandleClass,
  resizeHandleStyle,
  resizeLineStyle,
} from "./nodeStyle";

interface EditableNodeData {
  label: string;
  width: number;
  height: number;
  category?: string | null;
  onDataChange: (updates: { label: string }) => void;
  isBeingEditedByAnotherUser?: boolean;
  onNodeResize?: (updates: { width: number; height: number }) => void;
}

export const EditableNode = memo(
  ({ data, id, selected }: NodeProps<EditableNodeData>) => {
    const [isEditing, setIsEditing] = useState(false);
    const [label, setLabel] = useState(data.label);
    const { _id: canvasId } = useParams<{ _id: string }>();
    const textareaRef = useRef<HTMLTextAreaElement>(null);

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

    useEffect(() => {
      if (!isEditing) {
        setLabel(data.label);
      }
    }, [data.label, isEditing]);

    useEffect(() => {
      if (isEditing) {
        textareaRef.current?.focus();
      }
    }, [isEditing]);

    const handleDoubleClick = () => {
      if (!data.isBeingEditedByAnotherUser) {
        setIsEditing(true);
      }
    };

    const saveAndExit = () => {
      setIsEditing(false);
      if (label !== data.label) {
        data.onDataChange({ label });
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        saveAndExit();
      }
    };

    const isBeingEditedByAnotherUser =
      data.isBeingEditedByAnotherUser ?? false;

    return (
      <div
        className={`relative flex flex-col bg-white rounded-xl border transition-shadow duration-200 select-none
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
        style={{
          width: data.width || "100%",
          height: data.height || "100%",
        }}
        onDoubleClick={handleDoubleClick}
      >
        <NodeResizer
          isVisible={selected}
          minWidth={180}
          minHeight={100}
          handleStyle={resizeHandleStyle}
          lineStyle={resizeLineStyle}
          onResizeEnd={(_event, params) => {
            data.onNodeResize?.({ width: params.width, height: params.height });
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

        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 flex-shrink-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Note
          </span>
          {isBeingEditedByAnotherUser && (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Editing...
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 px-3.5 py-2.5 overflow-y-auto">
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={saveAndExit}
              onKeyDown={handleKeyDown}
              placeholder="Write your note... (Shift+Enter to save)"
              className="nodrag w-full h-full text-sm leading-relaxed text-slate-800 placeholder-slate-400 outline-none bg-transparent resize-none"
            />
          ) : (
            <p
              className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                data.label ? "text-slate-800" : "text-slate-400 italic"
              }`}
            >
              {data.label || "Double-click to edit..."}
            </p>
          )}
        </div>

        {data.category && (
          <div className="px-3.5 pb-2.5 pt-1 flex items-center flex-shrink-0">
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shadow-sm ${getTagColor(
                data.category
              )}`}
              title={`Category: ${data.category}`}
            >
              {data.category}
            </span>
          </div>
        )}
      </div>
    );
  }
);
