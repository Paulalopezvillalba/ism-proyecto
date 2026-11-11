export type Degree = 'COMPUTING' | 'ELECTRICAL' | 'MECHANICAL' | 'ELECTRONICS' | 'CHEMISTRY' | 'BIOLOGY' | 'VETERINARY';

export interface User {
    id: string;
    name: string;
    lastname: string;
    email: string;
    password: string;
    punishment: number;
    loaned_items: number;
    degree: Degree;
    blocked: boolean;
}