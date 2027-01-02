import { DamageClass } from "../types/dataset";

export type CategoryColors = Record<DamageClass, string>;

export const DEFAULT_CATEGORY_COLORS: CategoryColors = {
  fallen_tree: "#8B5A2B",
  damaged_house: "#DC2626",
  broken_light: "#F59E0B",
};
