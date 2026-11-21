export type IncidenceType = 'DAMAGE' | 'MISUSE';

export interface Incidence {
  id: string;
  date: Date;
  type: IncidenceType;
  description: string;
  id_user: string;
  id_return: string;
}