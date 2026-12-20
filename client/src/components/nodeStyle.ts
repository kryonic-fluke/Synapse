import type { CSSProperties } from "react";

export const resizeHandleStyle: CSSProperties = {
  width: 14,
  height: 14,
  borderRadius: 4,
  backgroundColor: "#ffffff",
  border: "2px solid #2563eb",
  boxShadow: "0 1px 4px rgba(15, 23, 42, 0.25)",
  zIndex: 30,
};

export const resizeLineStyle: CSSProperties = {
  borderColor: "#3b82f6",
  borderWidth: 2,
};

export const connectionHandleClass =
  "!w-3 !h-3 !bg-white !border-2 !border-slate-400 hover:!border-blue-500 hover:!scale-125 transition-all";
