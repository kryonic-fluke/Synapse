import { memo, useState, useRef, useCallback, useEffect } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "reactflow";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} from "firebase/storage";
import { getTagColor } from "../services/getTagColor";
import {
  connectionHandleClass,
  resizeHandleStyle,
  resizeLineStyle,
} from "./nodeStyle";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

interface ImageNodeData {
  url: string;
  width: number;
  height: number;
  path?: string;
  category?: string | null;
  onDataChange: (updates: { url?: string; path?: string }) => void;
  onNodeResize?: (updates: { width: number; height: number }) => void;
  isBeingEditedByAnotherUser?: boolean;
}

export const ImageNode = memo(
  ({ data, selected }: NodeProps<ImageNodeData>) => {
    const [isLoading, setIsLoading] = useState(false);
    const [imgUri, setImgUri] = useState("");
    const [hasError, setHasError] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { _id: canvasId } = useParams<{ _id: string }>();

    useEffect(() => {
      setImgUri("");
    }, [data.url]);

    const displayUrl = imgUri || data.url;

    const handleFileUpload = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !canvasId) return;

        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }

        const ext = ALLOWED_MIME_TYPES[file.type];
        if (!ext) {
          toast.error("Only PNG, JPEG, WEBP, or GIF images are allowed.");
          return;
        }

        if (file.size >= MAX_IMAGE_SIZE_BYTES) {
          toast.error("Image must be smaller than 5 MB.");
          return;
        }

        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
          setImgUri(reader.result as string);
        };

        const performUpload = async () => {
          setIsLoading(true);
          setHasError(false);

          try {
            const storage = getStorage();
            const safePath = `canvas-images/${canvasId}/${crypto.randomUUID()}.${ext}`;
            const storageRef = ref(storage, safePath);

            await uploadBytes(storageRef, file, { contentType: file.type });
            const downloadURL = await getDownloadURL(storageRef);

            const oldImagePath = data.path;
            data.onDataChange({ url: downloadURL, path: safePath });

            if (oldImagePath && oldImagePath !== safePath) {
              const oldImageRef = ref(storage, oldImagePath);
              await deleteObject(oldImageRef).catch((err) => {
                console.warn("Failed to remove previous image:", err);
              });
            }
          } catch (error) {
            console.error("Error uploading image:", error);
            setHasError(true);
            setImgUri("");
            toast.error("Failed to upload image.");
          } finally {
            setIsLoading(false);
          }
        };

        performUpload();
      },
      [data, canvasId]
    );

    const handleUploadClick = useCallback(() => {
      fileInputRef.current?.click();
    }, []);

    const handleImageLoad = useCallback(() => {
      setIsLoading(false);
      setHasError(false);
    }, []);

    const handleImageError = useCallback(() => {
      setIsLoading(false);
      setHasError(true);
    }, []);

    const hasImage = Boolean(displayUrl);
    const isBeingEditedByAnotherUser =
      data.isBeingEditedByAnotherUser ?? false;

    return (
      <div
        className={`group relative flex flex-col rounded-xl bg-white border transition-shadow duration-200 select-none
          ${
            isBeingEditedByAnotherUser
              ? "border-emerald-500 ring-2 ring-emerald-400/30 shadow-md"
              : selected
                ? "border-blue-500 shadow-lg"
                : !hasImage
                  ? "border-dashed border-slate-300 shadow-sm hover:border-blue-400"
                  : "border-slate-200 shadow-sm hover:shadow-md"
          }
        `}
        style={{ width: data.width || "100%", height: data.height || "100%" }}
      >
        <NodeResizer
          isVisible={selected}
          minWidth={160}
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

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileUpload}
          style={{ display: "none" }}
        />

        {hasImage && !isLoading && (
          <button
            type="button"
            onClick={handleUploadClick}
            className={`nodrag absolute top-2.5 right-2.5 bg-slate-900/80 hover:bg-slate-900 text-white
                     px-2.5 py-1 rounded-md text-xs font-medium shadow-md transition-opacity z-20
                     ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
          >
            Replace
          </button>
        )}

        <div className="flex-1 min-h-0 w-full flex items-center justify-center p-2 overflow-hidden rounded-xl">
          {!hasImage ? (
            <button
              type="button"
              onClick={handleUploadClick}
              className="nodrag w-full h-full flex flex-col items-center justify-center gap-2
                         text-slate-400 hover:text-blue-600 hover:bg-slate-50 transition-colors rounded-lg p-3"
              aria-label="Upload an image"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-9 w-9"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                />
              </svg>
              <span className="text-sm font-semibold">Click to upload image</span>
              <span className="text-[11px] text-slate-400">
                PNG, JPG, WEBP, GIF · Max 5 MB
              </span>
            </button>
          ) : isLoading ? (
            <div className="flex flex-col items-center gap-2 text-slate-500">
              <div className="h-7 w-7 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
              <p className="text-xs font-medium">Uploading...</p>
            </div>
          ) : hasError ? (
            <div className="text-center text-red-500 p-3">
              <p className="text-sm font-medium mb-2">Failed to load image</p>
              <button
                type="button"
                onClick={handleUploadClick}
                className="nodrag px-3 py-1.5 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors text-xs font-semibold"
              >
                Choose Different Image
              </button>
            </div>
          ) : (
            <img
              src={displayUrl}
              alt="User uploaded content"
              className="w-full h-full object-contain rounded-lg pointer-events-none"
              onLoad={handleImageLoad}
              onError={handleImageError}
              draggable={false}
            />
          )}
        </div>

        {data.category && (
          <div className="px-3 pb-2.5 flex items-center flex-shrink-0">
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
