export type ItemDepartment = 'COMPUTING' | 'CHEMISTRY' | 'INDUSTRIAL' | 'LIBRARY'; 
export type ItemType = 'LAPTOP' | 'CAMERA' | 'BOARD' | 'MICROSCOPE' | 'BOOK' | 'DISC' | 'SAFETY_GOGGLES' | 'HELMET';
export type ItemState = 'AVAILABLE' | 'LOANED';

export interface Item {
  id: string; 
  name: string;
  description: string;
  department: ItemDepartment;
  type: ItemType;
  state: ItemState;
  num_days_limit: number; //numero de dias máximo que puede estar prestamo
  photo: string; 
  exclusive: boolean;
  exclusive_degrees: string[]; // Carreras que tienen acceso exclusivo si exclusive es true
  tag: string;
  id_admin: string; // FK del administrador que lo registró
}