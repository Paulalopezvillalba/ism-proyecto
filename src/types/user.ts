
export type Degree =
  | 'COMPUTING'
  | 'ELECTRICAL'
  | 'MECHANICAL'
  | 'ELECTRONICS'
  | 'CHEMISTRY'
  | 'BIOLOGY'
  | 'VETERINARY';

export interface User {
  id: string;
  name: string;
  lastname: string;
  email: string;
  punishment: number;
  last_return_id?: string;
  last_penalty_return_id?: string;
  loaned_items: string[];
  degree: Degree;
  blocked: boolean;
}
