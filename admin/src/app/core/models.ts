export type LeadStatus = 'new' | 'in_progress' | 'closed';

export interface LeadListItem {
  id: number;
  created_at: string;
  status: LeadStatus;
  name: string;
  contact: string;
  message_preview: string | null;
  service_id: string | null;
  page: string;
  source: string | null;
  has_note: boolean;
}

export interface LeadList {
  items: LeadListItem[];
  total: number;
  page: number;
  per_page: number;
  counts: Record<LeadStatus, number>;
}

export interface Lead {
  id: number;
  created_at: string;
  updated_at: string | null;
  status: LeadStatus;
  name: string;
  contact: string;
  message: string | null;
  note: string | null;
  page: string;
  form: Record<string, string | number | null>;
  attribution: Record<string, string | null>;
  consent: {
    created_at: string;
    ip: string | null;
    user_agent: string | null;
    page_url: string;
    version: string;
  } | null;
}

/** Тело ошибки API: {"success": false, "error": "…"} */
export interface ApiError {
  success: false;
  error: string;
  fields?: Record<string, string>;
  retry_after_minutes?: number;
}
