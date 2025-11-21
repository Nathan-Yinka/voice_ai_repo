import { Device } from '@twilio/voice-sdk';
import type { TwilioTokenRequest, TwilioTokenResponse } from '../types/twilio';
import API_CONFIG from '../config/apiConfig';

class TwilioService {
  private device: Device | null = null;
  private currentCall: any = null;
  private token: TwilioTokenResponse | null = null;
  private onConnect?: (call: any) => void;
  private onDisconnect?: () => void;
  private onError?: (err: any) => void;
  private handlersBound: boolean = false;

  async fetchToken(companyId: string): Promise<TwilioTokenResponse> {
    try {
      const response = await fetch(API_CONFIG.TWILIO_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          company_id: companyId,
          ttl: 3600
        } as TwilioTokenRequest)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to get token');
      }

      const tokenData = await response.json() as TwilioTokenResponse;
      return tokenData;

    } catch (error) {
      throw error;
    }
  }

  async initialize(companyId: string): Promise<void> {
    try {
      // Fetch token
      this.token = await this.fetchToken(companyId);

      // Create Twilio Device
      // If an existing device exists, destroy it first to avoid double listeners
      if (this.device) {
        try { this.device.destroy(); } catch {}
        this.device = null;
        this.handlersBound = false;
      }
      this.device = new Device(this.token.access_token, {
        logLevel: 0 // Silent - no console logs
      });

      // Set up event handlers
      this.setupEventHandlers();

      // Register the device (required for making calls)
      // Note: For outbound calls, registration is optional but recommended
      // The device will auto-register when connect() is called if not already registered

    } catch (error) {
      throw error;
    }
  }

  private setupEventHandlers(): void {
    if (!this.device) return;
    if (this.handlersBound) return;

    this.device.on('error', (error: any) => {
      if (this.onError) this.onError(error);
    });

    this.handlersBound = true;
  }

  private attachCallListeners(call: any): void {
    if (!call) return;

    let acceptFired = false;

    // Helper to handle call end consistently
    const handleCallEnd = () => {
            this.currentCall = null;
            if (this.onDisconnect) {
              this.onDisconnect();
            }
    };

    // Listen for when call is accepted/answered (picked up)
    call.on('accept', () => {
      if (!acceptFired && this.onConnect) {
        acceptFired = true;
        this.onConnect(call);
      }
    });

    // Listen for when call is disconnected
    call.on('disconnect', () => {
      handleCallEnd();
    });

    // Listen for when call is cancelled
    call.on('cancel', () => {
      handleCallEnd();
    });

    // Listen for when call is rejected
    call.on('reject', () => {
      handleCallEnd();
    });

    // Listen for call errors
    call.on('error', (error: any) => {
      if (error && (error.message?.includes('disconnect') || error.code === 31005)) {
        handleCallEnd();
      }
    });
  }

  async makeCall(customerPhone: string, fromNumber: string): Promise<void> {
    if (!this.device) {
      throw new Error('Twilio device not initialized');
    }

    // Check device state - wait for device to be ready if needed
    if (this.device.state === 'destroyed') {
      throw new Error('Twilio device has been destroyed. Please reinitialize.');
    }

    // Wait for device to be ready (if not already)
    // The device should be ready after initialization, but we check anyway
    if (this.device.state === 'unregistered') {
      // Device is unregistered, but that's OK for outbound calls
      // The connect() call will handle registration automatically
    }

    // Ensure any previous call is fully cleaned up
    if (this.currentCall) {
      try {
        if (typeof this.currentCall.disconnect === 'function') {
          this.currentCall.disconnect();
        }
      } catch (e) {
        // Ignore disconnect errors
      }
      this.currentCall = null;
    }

    // Also ensure device has no active calls
    try {
      if (this.device && typeof this.device.disconnectAll === 'function') {
        this.device.disconnectAll();
      }
    } catch (e) {
      // Ignore disconnect errors
    }

    // Small delay to ensure cleanup completes
    await new Promise(resolve => setTimeout(resolve, 100));

    try {
      // Validate phone number format
      if (!customerPhone || !customerPhone.trim()) {
        throw new Error('Phone number is required');
      }

      // Device.connect() returns a Promise<Call>
      // We await it to get the Call object directly
      const call = await this.device.connect({
        params: {
          To: customerPhone.trim(),
          From: fromNumber.trim()
        }
      });

      // Store the call reference
      this.currentCall = call;

      // Attach event listeners to the Call object
      this.attachCallListeners(call);
    } catch (error: any) {
      this.currentCall = null;
      
      // Extract meaningful error message
      let errorMessage = 'Failed to make call';
      let errorCode: number | null = null;
      
      // Handle Twilio SDK error structure: { payload: { error: { code, message } }, type, version }
      if (error?.payload?.error) {
        errorCode = error.payload.error.code;
        errorMessage = error.payload.error.message || 'Unknown Twilio error';
      } else if (error?.error) {
        // Alternative structure: { error: { code, message } }
        errorCode = error.error.code;
        errorMessage = error.error.message || 'Unknown Twilio error';
      } else if (error instanceof Error) {
        errorMessage = error.message || error.toString() || 'Unknown error';
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error && typeof error === 'object') {
        // Check for common error properties
        if (error.message && typeof error.message === 'string') {
          errorMessage = error.message;
          errorCode = error.code;
        } else if (error.code) {
          // Twilio error codes
          const codeMessage = error.message || error.toString() || 'Unknown error';
          errorCode = error.code;
          errorMessage = codeMessage;
        } else if (error.name) {
          errorMessage = `${error.name}: ${error.message || error.toString() || 'Unknown error'}`;
        } else if (error.toString && typeof error.toString === 'function') {
          errorMessage = error.toString();
        } else {
          // Last resort - try to stringify, but handle circular references
          try {
            errorMessage = JSON.stringify(error);
          } catch (e) {
            errorMessage = 'Unknown error occurred';
          }
        }
      } else {
        errorMessage = String(error) || 'Unknown error';
      }
      
      // Ensure we have a valid error message
      if (!errorMessage || errorMessage === 'undefined' || errorMessage === 'null' || errorMessage.trim() === '') {
        errorMessage = 'Failed to make call. The device may not be ready or there was a connection issue.';
      }
      
      // Format error message with code if available
      if (errorCode) {
        errorMessage = `[${errorCode}] ${errorMessage}`;
      }
      
      // If JWT is invalid, suggest re-initializing
      if (errorCode === 31204 || errorMessage.includes('JWT is invalid') || errorMessage.includes('JWT')) {
        errorMessage += '. The token may have expired. Please try again or refresh the page.';
      }
      
      throw new Error(errorMessage);
    }
  }

  hangupCall(): void {
    if (this.currentCall && typeof this.currentCall.disconnect === 'function') {
      try {
      this.currentCall.disconnect();
      } catch (e) {
        // Ignore disconnect errors
      }
      this.currentCall = null;
    }
    // Ensure all calls are terminated
    if (this.device) {
      try {
        this.device.disconnectAll();
      } catch (e) {
        // Ignore disconnect errors
      }
    }
  }

  getSipNumber(): string | null {
    return this.token?.sip_number || null;
  }

  isReady(): boolean {
    return this.device !== null && !this.currentCall;
  }

  getCurrentCall(): any {
    return this.currentCall;
  }

  // Call control methods

  /**
   * Mute or unmute the current call
   * @param shouldMute - true to mute, false to unmute. Defaults to true.
   */
  muteCall(shouldMute: boolean = true): void {
    if (this.currentCall && typeof this.currentCall.mute === 'function') {
      try {
        this.currentCall.mute(shouldMute);
      } catch (e) {
        throw new Error('Failed to mute/unmute call');
      }
    } else {
      throw new Error('No active call to mute');
    }
  }

  /**
   * Check if the current call is muted
   * @returns true if muted, false otherwise
   */
  isCallMuted(): boolean {
    if (this.currentCall && typeof this.currentCall.isMuted === 'function') {
      try {
        return this.currentCall.isMuted();
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  /**
   * Send DTMF digits (for dialing numbers during a call)
   * @param digits - String of digits to send (e.g., "1234" or "w" for wait, "p" for pause)
   */
  sendDigits(digits: string): void {
    if (this.currentCall && typeof this.currentCall.sendDigits === 'function') {
      try {
        this.currentCall.sendDigits(digits);
      } catch (e) {
        throw new Error('Failed to send digits');
      }
    } else {
      throw new Error('No active call to send digits');
    }
  }

  /**
   * Get the local media stream (your microphone)
   * @returns MediaStream or undefined
   */
  getLocalStream(): MediaStream | undefined {
    if (this.currentCall && typeof this.currentCall.getLocalStream === 'function') {
      try {
        return this.currentCall.getLocalStream();
      } catch (e) {
        return undefined;
      }
    }
    return undefined;
  }

  /**
   * Get the remote media stream (other party's audio)
   * @returns MediaStream or undefined
   */
  getRemoteStream(): MediaStream | undefined {
    if (this.currentCall && typeof this.currentCall.getRemoteStream === 'function') {
      try {
        return this.currentCall.getRemoteStream();
      } catch (e) {
        return undefined;
      }
    }
    return undefined;
  }

  /**
   * Get the current call status
   * @returns Call status string (pending, connecting, ringing, open, closed, etc.)
   */
  getCallStatus(): string {
    if (this.currentCall && typeof this.currentCall.status === 'function') {
      try {
        return this.currentCall.status();
      } catch (e) {
        return 'unknown';
      }
    }
    return 'unknown';
  }

  /**
   * Get the call direction (incoming or outgoing)
   * @returns 'INCOMING' or 'OUTGOING'
   */
  getCallDirection(): string | null {
    if (this.currentCall && this.currentCall.direction) {
      return this.currentCall.direction;
    }
    return null;
  }

  /**
   * Get the call SID (unique identifier for the call)
   * @returns Call SID string or null
   */
  getCallSid(): string | null {
    if (this.currentCall && this.currentCall.parameters) {
      return this.currentCall.parameters.CallSid || null;
    }
    return null;
  }

  destroy(): void {
    if (this.device) {
      try {
        this.device.destroy();
      } catch (e) {
        // Ignore destroy errors
      }
      this.device = null;
    }
    this.currentCall = null;
    this.token = null;
    this.handlersBound = false;
  }

  setListeners(listeners: {
    onConnect?: (call: any) => void;
    onDisconnect?: () => void;
    onError?: (err: any) => void;
  }): void {
    this.onConnect = listeners.onConnect;
    this.onDisconnect = listeners.onDisconnect;
    this.onError = listeners.onError;
  }
}

export const twilioService = new TwilioService();

