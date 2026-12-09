export const GAMEPLAY_RULESET = '2.5.0-mechanics.1' as const;

export const GENIUS_MECHANIC_FLAGS = ['echo', 'spring', 'timedGate'] as const;
export type GeniusMechanicFlag = (typeof GENIUS_MECHANIC_FLAGS)[number];
export interface CloudGameplaySettings {
  packAnimations: boolean;
  disabledMechanics: GeniusMechanicFlag[];
}

export interface GameplayRunMetadata {
  ruleset: typeof GAMEPLAY_RULESET;
  intensity: 'standard' | 'genius';
  durationSeconds: number;
  revived: boolean;
}

export interface EquipmentOpenRequest {
  ruleset: typeof GAMEPLAY_RULESET;
  requestId: string;
  count: 1 | 5;
}

export interface EquipmentOpenReceipt {
  requestId: string;
  cost: number;
  balance: number;
  rewards: Array<{ id: string; kind: 'theme' | 'skin' }>;
}

export interface EquipmentBackend {
  openEquipmentPack(request: EquipmentOpenRequest, profile: import('../types').PlayerProfile): Promise<EquipmentOpenReceipt>;
}

export interface EquipmentWallet {
  balance: number;
  rewards: EquipmentOpenReceipt['rewards'];
  available: Array<EquipmentOpenReceipt['rewards'][number] & { label: string }>;
  unitCost: number;
  enabled: boolean;
}

export interface GameAnnouncement {
  id: number;
  title: string;
  message: string;
  updated: number;
}
