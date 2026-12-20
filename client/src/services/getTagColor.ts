export const getTagColor = (category: string | null | undefined): string => {
  switch (category?.trim().toLowerCase()) {
    case "bug report":
      return "bg-red-500 text-white";
    case "feature request":
      return "bg-blue-500 text-white";
    case "question":
      return "bg-purple-500 text-white";
    case "task":
      return "bg-green-500 text-white";
    case "key insight":
      return "bg-yellow-500 text-black";
    case "decision":
      return "bg-gray-800 text-white";
    case "anticipation":
      return "animate-pulse-cyan text-white";
    case "immediate":
      return "animate-impulse-fuchsia text-white";
    case "moat":
      return "bg-amber-600 text-white";
    case "prescient":
      return "bg-teal-600 text-white";
    default:
      return "bg-gray-400 text-white";
  }
};
