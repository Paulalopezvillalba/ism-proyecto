import type { ItemDepartment, ItemType, ItemState } from "../types/item";
import type { Degree } from "../types/user";

export const DEPARTMENT_LABELS: Record<ItemDepartment, string> = {
  COMPUTING: "Informática",
  CHEMISTRY: "Química",
  INDUSTRIAL: "Industrial",
  LIBRARY: "Biblioteca",
};

export const TYPE_LABELS: Record<ItemType, string> = {
  LAPTOP: "Portátil",
  CAMERA: "Cámara",
  BOARD: "Placa",
  MICROSCOPE: "Microscopio",
  BOOK: "Libro",
  DISC: "Disco",
  SAFETY_GOGGLES: "Gafas de seguridad",
  HELMET: "Casco",
};

export const STATE_LABELS: Record<ItemState, string> = {
  AVAILABLE: "Disponible",
  LOANED: "Prestado",
};

export const DEGREE_LABELS: Record<Degree, string> = {
  COMPUTING: "Ing. Informática",
  ELECTRICAL: "Ing. Eléctrica",
  MECHANICAL: "Ing. Mecánica",
  ELECTRONICS: "Ing. Electrónica Industrial",
  CHEMISTRY: "Química",
  BIOLOGY: "Biología",
  VETERINARY: "Veterinaria",
};