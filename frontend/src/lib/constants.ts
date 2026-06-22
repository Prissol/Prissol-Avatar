import type { CategoryId } from "@/types";

export const TAX_RATE = 0.08;

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  pizzas: "Pizzas",
  sides: "Sides",
  drinks: "Drinks",
  desserts: "Desserts",
};

export const CATEGORY_GRADIENTS: Record<CategoryId, string> = {
  pizzas: "from-red-600 via-red-500 to-orange-500",
  sides: "from-amber-500 via-yellow-500 to-orange-400",
  drinks: "from-blue-600 via-sky-500 to-cyan-400",
  desserts: "from-amber-700 via-rose-500 to-pink-500",
};
