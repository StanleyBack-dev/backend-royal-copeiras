export interface IPosition {
  idPositions: string;
  name: string;
  normalizedName?: string;
  isActive: boolean;
  allocatesStaff: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}
