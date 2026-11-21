export type IncidenceType = 'DAMAGE' | 'LOSS' | 'DELAY' | 'MISUSE';

export interface Incidence {
  id: string;
  date: Date;
  type: IncidenceType;
  description: string;
  id_user: string;
  id_return: string;
}