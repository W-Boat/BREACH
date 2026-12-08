export const GAMEPLAY_RULESET = '2.5.0-mechanics.1' as const;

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
  openEquipmentPack(request: EquipmentOpenRequest): Promise<EquipmentOpenReceipt>;
}
