export interface TwilioTokenRequest {
  company_id: string;
  ttl?: number;
}

export interface TwilioTokenResponse {
  access_token: string;
  account_sid: string;
  company_identity: string;
  sip_number: string;
  company_id: string;
  expires_in: number;
  expires_at: number;
}

export interface CallStatus {
  status: 'idle' | 'initializing' | 'ready' | 'calling' | 'connected' | 'error';
  message?: string;
}

export interface CallInfo {
  callId?: string;
  duration: string;
  status: string;
}


