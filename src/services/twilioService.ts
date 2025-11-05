import { Device } from '@twilio/voice-sdk';
import type { TwilioTokenRequest, TwilioTokenResponse } from '../types/twilio';

class TwilioService {
  private device: Device | null = null;
  private currentCall: any = null;
  private token: TwilioTokenResponse | null = null;
  private onConnect?: (call: any) => void;
  private onDisconnect?: () => void;
  private onError?: (err: any) => void;
  private statusCheckInterval: number | null = null;
  private handlersBound: boolean = false;

  async fetchToken(companyId: string): Promise<TwilioTokenResponse> {
    try {
      console.log(`[TwilioService] Fetching token for company: ${companyId}`);
      
      const response = await fetch('https://voice.dev.oxypu.com/twilio/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          company_id: companyId,
          ttl: 3600
        } as TwilioTokenRequest)
      });

      console.log(`[TwilioService] Token response status: ${response.status}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to get token');
      }

      const tokenData = await response.json() as TwilioTokenResponse;
      console.log('[TwilioService] Token received successfully');
      return tokenData;

    } catch (error) {
      console.error('[TwilioService] Token fetch failed:', error);
      throw error;
    }
  }

  async initialize(companyId: string): Promise<void> {
    try {
      console.log(`[TwilioService] Initializing for company: ${companyId}`);

      // Fetch token
      this.token = await this.fetchToken(companyId);
      console.log('[TwilioService] Token received, SIP:', this.token.sip_number);

      // Create Twilio Device
      // If an existing device exists, destroy it first to avoid double listeners
      if (this.device) {
        try { this.device.destroy(); } catch {}
        this.device = null;
        this.handlersBound = false;
      }
      this.device = new Device(this.token.access_token, {
        logLevel: 1
      });

      // Set up event handlers
      this.setupEventHandlers();

      console.log('[TwilioService] Initialization complete');

    } catch (error) {
      console.error('[TwilioService] Initialization failed:', error);
      throw error;
    }
  }

  private setupEventHandlers(): void {
    if (!this.device) return;
    if (this.handlersBound) return; // prevent duplicate bindings

    this.device.on('ready', () => {
      console.log('[TwilioService] Device ready');
    });

    this.device.on('error', (error: any) => {
      console.error('[TwilioService] Device error:', error);
      if (this.onError) this.onError(error);
    });

    this.device.on('connect', (call: any) => {
      console.log('[TwilioService] Call connected');
      this.currentCall = call;
      
      // Helper to handle call end consistently
      const handleCallEnd = (eventName: string) => {
        console.log(`[TwilioService] Call ended via ${eventName}`);
        // Clear status monitoring
        if (this.statusCheckInterval !== null) {
          clearInterval(this.statusCheckInterval);
          this.statusCheckInterval = null;
        }
        this.currentCall = null;
        if (this.onDisconnect) {
          console.log('[TwilioService] Firing onDisconnect callback');
          // Use setTimeout to ensure state updates happen after event processing
          setTimeout(() => {
            console.log('[TwilioService] Executing onDisconnect callback');
            this.onDisconnect!();
          }, 100);
        } else {
          console.warn('[TwilioService] onDisconnect callback is not set!');
        }
      };
      
      // Monitor call status aggressively to catch remote disconnects
      // When remote party hangs up, Twilio logs show "disconnected-by-remote" but event might not fire
      // Clear any prior interval before setting a new one
      if (this.statusCheckInterval !== null) {
        clearInterval(this.statusCheckInterval);
        this.statusCheckInterval = null;
      }
      // Try multiple ways to read call status (Twilio SDK might use different properties)
      const getCallStatus = (callObj: any): string => {
        return callObj?.status || 
               callObj?.state || 
               callObj?.callSid ? 'active' : 'unknown';
      };
      
      let lastStatus = getCallStatus(call);
      let consecutiveClosedChecks = 0;
      
      this.statusCheckInterval = window.setInterval(() => {
        // If call reference is lost, it likely means the call disconnected
        if (!this.currentCall) {
          console.log('[TwilioService] Status check: currentCall is null, assuming disconnected');
          if (this.statusCheckInterval !== null) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
          }
          // Fire disconnect callback since call is gone
          if (this.onDisconnect) {
            this.onDisconnect();
          }
          return;
        }
        
        // Check if call object has been invalidated (check for disconnect method existence)
        try {
          if (typeof this.currentCall.disconnect !== 'function' && typeof this.currentCall.getDirection !== 'function') {
            console.log('[TwilioService] Status check: call object invalidated, assuming disconnected');
            if (this.statusCheckInterval !== null) {
              clearInterval(this.statusCheckInterval);
              this.statusCheckInterval = null;
            }
            this.currentCall = null;
            if (this.onDisconnect) {
              this.onDisconnect();
            }
            return;
          }
        } catch (e) {
          // Call object might throw when accessing properties if it's been cleaned up
          console.log('[TwilioService] Status check: call object access error, assuming disconnected', e);
          if (this.statusCheckInterval !== null) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
          }
          this.currentCall = null;
          if (this.onDisconnect) {
            this.onDisconnect();
          }
          return;
        }
        
        // Check status from the call object directly using multiple property names
        let currentStatus: string;
        try {
          currentStatus = getCallStatus(this.currentCall);
        } catch (e) {
          // If we can't read status, call might be disconnected
          console.log('[TwilioService] Status check: cannot read call status, assuming disconnected', e);
          if (this.statusCheckInterval !== null) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
          }
          this.currentCall = null;
          if (this.onDisconnect) {
            this.onDisconnect();
          }
          return;
        }
        
        const isCallEnded = currentStatus === 'closed' || 
                           currentStatus === 'disconnected' || 
                           currentStatus === 'completed' || 
                           currentStatus === 'failed' ||
                           currentStatus === 'busy' || 
                           currentStatus === 'no-answer' ||
                           currentStatus === 'canceled' ||
                           currentStatus === 'cancelled';
        
        // If status indicates call ended, trigger disconnect immediately
        if (isCallEnded) {
          console.log(`[TwilioService] Call ended detected via status check: ${currentStatus}`);
          // Clear interval first
          if (this.statusCheckInterval !== null) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
          }
          // Reset state and fire callback immediately (no delay needed since we detected it via polling)
          this.currentCall = null;
          if (this.onDisconnect) {
            console.log('[TwilioService] Firing onDisconnect callback from status polling');
            this.onDisconnect();
          } else {
            console.warn('[TwilioService] onDisconnect callback is not set (from status polling)!');
          }
          return;
        }
        
        // Additional check: Try calling a method that would fail if call is disconnected
        // This catches cases where status hasn't updated but call is actually dead
        try {
          const direction = this.currentCall.direction;
          const callSid = this.currentCall.parameters?.CallSid;
          // If these are suddenly undefined/null, call might be ending
          if (!direction && !callSid && lastStatus !== 'unknown') {
            console.log('[TwilioService] Status check: call properties lost, assuming disconnected');
            if (this.statusCheckInterval !== null) {
              clearInterval(this.statusCheckInterval);
              this.statusCheckInterval = null;
            }
            this.currentCall = null;
            if (this.onDisconnect) {
              this.onDisconnect();
            }
            return;
          }
        } catch (e) {
          // If accessing properties throws, call is likely disconnected
          console.log('[TwilioService] Status check: call property access error, assuming disconnected', e);
          if (this.statusCheckInterval !== null) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
          }
          this.currentCall = null;
          if (this.onDisconnect) {
            this.onDisconnect();
          }
          return;
        }
        
        // Also check if status changed (for logging)
        if (currentStatus !== lastStatus) {
          console.log(`[TwilioService] Call status changed: ${lastStatus} -> ${currentStatus}`);
          lastStatus = currentStatus;
        }
        
        // Additional check: if we can't read status but call seems inactive, try to detect
        // Some edge cases where status might be undefined but call is actually disconnected
        if (currentStatus === 'unknown' && this.currentCall.isMuted === undefined && this.currentCall.mute === undefined) {
          consecutiveClosedChecks++;
          // After 3 consecutive checks with no valid status, assume disconnected
          if (consecutiveClosedChecks >= 3) {
            console.log('[TwilioService] Call appears disconnected (no valid status after checks)');
            handleCallEnd('status-unknown-disconnected');
          }
        } else {
          consecutiveClosedChecks = 0;
        }
      }, 50); // Check every 50ms for very fast response to remote hangups
      
      // Attach comprehensive listeners directly to the Call object
      // These catch all disconnect scenarios: manual hangup, remote hangup, network errors, etc.
      
      // Primary disconnect handler - should fire when remote hangs up
      call.on('disconnect', () => {
        console.log('[TwilioService] Call disconnect event fired');
        handleCallEnd('disconnect-event');
      });
      
      call.on('cancel', () => {
        console.log('[TwilioService] Call cancel event fired');
        handleCallEnd('cancel-event');
      });
      
      call.on('reject', () => {
        console.log('[TwilioService] Call reject event fired');
        handleCallEnd('reject-event');
      });
      
      // Listen for any error that might indicate disconnection
      call.on('error', (error: any) => {
        console.error('[TwilioService] Call error event:', error);
        // Some errors indicate the call ended
        if (error && (error.message?.includes('disconnect') || error.code === 31005)) {
          handleCallEnd('call-error');
        }
      });
      
      // Listen for status changes - when remote hangs up, status changes
      call.on('warning', (name: string, data: any) => {
        console.warn('[TwilioService] Call warning:', name, data);
        // Some warnings might indicate call ending
        if (data && (data.message?.includes('ended') || data.message?.includes('disconnect'))) {
          handleCallEnd('warning');
        }
      });
      
      // Listen for audio events that might indicate call state changes
      call.on('mute', () => {
        console.log('[TwilioService] Call muted');
      });
      
      call.on('unmute', () => {
        console.log('[TwilioService] Call unmuted');
      });
      
      if (this.onConnect) this.onConnect(call);
    });

    // Device-level disconnect (backup, in case call object events don't fire)
    this.device.on('disconnect', () => {
      console.log('[TwilioService] Device disconnected');
      // Clear status monitoring
      if (this.statusCheckInterval !== null) {
        clearInterval(this.statusCheckInterval);
        this.statusCheckInterval = null;
      }
      this.currentCall = null;
      if (this.onDisconnect) {
        // Use setTimeout to ensure state updates happen after event processing
        setTimeout(() => {
          this.onDisconnect!();
        }, 100);
      }
    });

    this.handlersBound = true;
  }

  async makeCall(customerPhone: string, fromNumber: string): Promise<void> {
    if (!this.device) {
      throw new Error('Twilio device not initialized');
    }

    if (this.currentCall) {
      throw new Error('Another call is already in progress');
    }

    try {
      console.log(`[TwilioService] Making call to ${customerPhone} from ${fromNumber}`);

      // Start the call - listeners will be attached in the Device 'connect' event
      // The connect event is the reliable way to get the Call object
      this.device.connect({
        params: {
          To: customerPhone,
          From: fromNumber
        }
      });

      // Note: We don't set currentCall here because device.connect() may return a Promise
      // The Device 'connect' event will fire with the actual Call object, and we'll
      // attach listeners there (in setupEventHandlers)

    } catch (error) {
      console.error('[TwilioService] Failed to make call:', error);
      this.currentCall = null;
      throw error;
    }
  }

  hangupCall(): void {
      console.log('[TwilioService] Hanging up call');
    
    // Clear status monitoring
    if (this.statusCheckInterval !== null) {
      clearInterval(this.statusCheckInterval);
      this.statusCheckInterval = null;
    }
    
    if (this.currentCall && typeof this.currentCall.disconnect === 'function') {
      try {
      this.currentCall.disconnect();
      } catch (e) {
        console.warn('[TwilioService] currentCall.disconnect warning:', e);
      }
      this.currentCall = null;
    }
    // Ensure all calls are terminated
    if (this.device) {
      try {
        this.device.disconnectAll();
      } catch (e) {
        console.warn('[TwilioService] disconnectAll warning:', e);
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

  destroy(): void {
    // Clear status monitoring
    if (this.statusCheckInterval !== null) {
      clearInterval(this.statusCheckInterval);
      this.statusCheckInterval = null;
    }
    
    if (this.device) {
      try {
        this.device.destroy();
      } catch (e) {
        console.warn('[TwilioService] Error destroying device:', e);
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
