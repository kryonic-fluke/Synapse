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

interface StickyNoteData {
  text: string;
  color: "yellow" | "pink" | "blue" | "green" | "purple";
  category?: string | null;
  width: number;
  height: number;
  onDataChange: (updates: { text?: string; color?: string }) => void;
  onNodeResize?: (updates: { width: number; height: number }) => void;
  isBeingEditedByAnotherUser?: boolean;
}

const colorThemes = {
  yellow: {
    card: "bg-amber-100 border-amber-300",
    header: "border-amber-200/80",
    swatch: "bg-amber-300 border-amber-400",
    label: "text-amber-800/70",
  },
  pink: {
    card: "bg-rose-100 border-rose-300",
    header: "border-rose-200/80",
    swatch: "bg-rose-300 border-rose-400",
    label: "text-rose-800/70",
  },
  blue: {
    card: "bg-sky-100 border-sky-300",
    header: "border-sky-200/80",
    swatch: "bg-sky-300 border-sky-400",
    label: "text-sky-800/70",
  },
  green: {
    card: "bg-emerald-100 border-emerald-300",
    header: "border-emerald-200/80",
    swatch: "bg-emerald-300 border-emerald-400",
    label: "text-emerald-800/70",
  },
  purple: {
    card: "bg-violet-100 border-violet-300",
    header: "border-violet-200/80",
    swatch: "bg-violet-300 border-violet-400",
    label: "text-violet-800/70",
  },
};

export const StickyNote = memo(
  ({ data, id, selected }: NodeProps<StickyNoteData>) => {
    const [isEditing, setIsEditing] = useState(false);
    const [text, setText] = useState(data.text || "");
    const [showColorPicker, setShowColorPicker] = useState(false);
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
        setText(data.text || "");
      }
    }, [data.text, isEditing]);

    useEffect(() => {
      if (isEditing && textareaRef.current) {
        textareaRef.current.focus();
      }
    }, [isEditing]);

    const handleDoubleClick = () => {
      if (!data.isBeingEditedByAnotherUser) {
        setIsEditing(true);
      }
    };

    const saveAndExit = () => {
      setIsEditing(false);
      if (text !== data.text) {
        data.onDataChange({ text });
      }
    };

    const handleColorChange = (newColor: keyof typeof colorThemes) => {
      data.onDataChange({ color: newColor });
      setShowColorPicker(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        saveAndExit();
      }
    };

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (
          showColorPicker &&
          !(event.target as Element)?.closest(".color-picker-container")
        ) {
          setShowColorPicker(false);
        }
      };

      if (showColorPicker) {
        document.addEventListener("mousedown", handleClickOutside);
        return () =>
          document.removeEventListener("mousedown", handleClickOutside);
      }
    }, [showColorPicker]);

    const isBeingEditedByAnotherUser =
      data.isBeingEditedByAnotherUser ?? false;
    const theme = colorThemes[data.color] || colorThemes.yellow;

    return (
      <div
        className={`relative flex flex-col rounded-xl border transition-shadow duration-200 select-none ${
          theme.card
        }
          ${
            isEditing
              ? "ring-2 ring-blue-500/25 shadow-lg"
              : isBeingEditedByAnotherUser
                ? "ring-2 ring-emerald-500/40 shadow-md"
                : selected
                  ? "shadow-lg"
                  : "shadow-sm hover:shadow-md"
          }
        `}
        style={{
          width: data.width || "100%",
          height: data.height || "100%",
        }}
      >
        <NodeResizer
          isVisible={selected}
          minWidth={170}
          minHeight={120}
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

        <div
          className={`flex items-center justify-between px-3.5 py-2 border-b ${theme.header} flex-shrink-0`}
        >
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${theme.label}`}
          >
            Sticky
          </span>

          <div className="flex items-center gap-2">
            {isBeingEditedByAnotherUser && (
              <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-white/70 px-1.5 py-0.5 rounded-full">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Editing
              </span>
            )}

            <div className="relative color-picker-container nodrag">
              <button
                type="button"
                onClick={() => setShowColorPicker(!showColorPicker)}
                className={`w-4 h-4 rounded-full border-2 shadow-sm hover:scale-110 transition-transform ${theme.swatch}`}
                title="Change note color"
                aria-label="Change sticky note color"
              />

              {showColorPicker && (
                <div className="absolute top-6 right-0 bg-white border border-slate-200 rounded-lg p-1.5 shadow-xl z-40 flex gap-1.5">
                  {(
                    Object.keys(colorThemes) as Array<keyof typeof colorThemes>
                  ).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleColorChange(color)}
                      disabled={isBeingEditedByAnotherUser}
                      className={`w-5 h-5 rounded-full border-2 ${colorThemes[color].swatch} ${
                        data.color === color
                          ? "ring-2 ring-slate-700 ring-offset-1"
                          : ""
                      } hover:scale-110 transition-transform`}
                      title={`Change to ${color}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div
          onDoubleClick={handleDoubleClick}
          className="flex-1 min-h-0 px-3.5 py-2.5 overflow-y-auto"
        >
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={saveAndExit}
              onKeyDown={handleKeyDown}
              className="nodrag w-full h-full resize-none font-medium outline-none bg-transparent text-[15px] leading-relaxed text-slate-900 placeholder-slate-500/70"
              placeholder="Write something... (Shift+Enter to save)"
            />
          ) : (
            <p
              className={`text-[15px] leading-relaxed font-medium whitespace-pre-wrap break-words ${
                data.text ? "text-slate-900" : "text-slate-600/70 italic"
              }`}
            >
              {data.text || "Double-click to edit..."}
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
