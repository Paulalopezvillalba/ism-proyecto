import type { ItemDepartment } from "./item";

export interface Admin {
  id: string;
  name: string;
  lastname: string;
  email: string;
  departments: ItemDepartment[];
}