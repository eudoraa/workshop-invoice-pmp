import { ClientPresetId } from '../types/invoice';

export interface ClientBadgeMeta {
  label: string;
  pillClass: string;
  dotClass: string;
}

const CLIENT_BADGE_MAP: Record<ClientPresetId | 'MIXED', ClientBadgeMeta> = {
  GOFLEET: {
    label: 'GoFleet',
    pillClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-600',
  },
  OLX: {
    label: 'OLXMobbi',
    pillClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-600',
  },
  MIXED: {
    label: 'Campuran',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
  },
};

/**
 * Returns semantic color classes and label for client preset badges.
 */
export function getClientBadgeMeta(client: ClientPresetId | 'MIXED'): ClientBadgeMeta {
  return CLIENT_BADGE_MAP[client] ?? CLIENT_BADGE_MAP.GOFLEET;
}
