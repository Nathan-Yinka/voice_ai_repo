import { useState, useEffect, useCallback } from 'react';
import { twilioService } from '../services/twilioService';
import type { CallStatus, CallInfo } from '../types/twilio';

export const useTwilioCalling = (companyId: string) => {
  const [status, setStatus] = useState<CallStatus>({ status: 'idle' });
  const [callInfo, setCallInfo] = useState<CallInfo>({ duration: '00:00', status: 'Idle' });
  const [sipNumber, setSipNumber] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);


  const updateCallInfo = useCallback((info: Partial<CallInfo>) => {
    setCallInfo(prev => ({ ...prev, ...info }));
  }, []);

  const initialize = useCallback(async () => {
    if (!companyId) {
      setStatus({ status: 'error', message: 'Company ID is required' });
      return;
    }

    try {
      setStatus({ status: 'initializing' });
      await twilioService.initialize(companyId);
      // Wire up event listeners after device init
      twilioService.setListeners({
        onConnect: () => {
          setStatus({ status: 'connected' });
          updateCallInfo({ status: 'Connected' });
        },
        onDisconnect: () => {
          console.log('[useTwilioCalling] onDisconnect callback fired - resetting state');
          // Always reset to ready when call disconnects (natural end or manual hangup)
          setStatus({ status: 'ready' });
          updateCallInfo({ status: 'Idle', duration: '00:00' });
          console.log('[useTwilioCalling] State reset complete');
        },
        onError: (err) => {
          console.error('[useTwilioCalling] Device error:', err);
          // On error, reset to ready so user can try again
          setStatus({ status: 'ready', message: String(err?.message || 'Connection error') });
          updateCallInfo({ status: 'Idle', duration: '00:00' });
        }
      });
      
      const sip = twilioService.getSipNumber();
      setSipNumber(sip);
      setIsInitialized(true);
      setStatus({ status: 'ready' });
      
    } catch (error) {
      console.error('[useTwilioCalling] Initialization failed:', error);
      setStatus({ 
        status: 'error', 
        message: error instanceof Error ? error.message : 'Initialization failed' 
      });
    }
  }, [companyId]);

  const makeCall = useCallback(async (customerPhone: string) => {
    if (!isInitialized || !sipNumber) {
      throw new Error('Twilio not initialized or no SIP number available');
    }

    try {
      setStatus({ status: 'calling' });
      updateCallInfo({ status: 'Calling...' });
      
      await twilioService.makeCall(customerPhone, sipNumber);
      // Stay in 'calling' state; we'll flip to 'connected' from onConnect
      
    } catch (error) {
      console.error('[useTwilioCalling] Call failed:', error);
      setStatus({ 
        status: 'error', 
        message: error instanceof Error ? error.message : 'Call failed' 
      });
      throw error;
    }
  }, [isInitialized, sipNumber, updateCallInfo]);

  const hangupCall = useCallback(() => {
    try {
      twilioService.hangupCall();
      // Immediately reset to ready (onDisconnect may not fire reliably on manual hangup)
      setStatus({ status: 'ready' });
      updateCallInfo({ status: 'Idle', duration: '00:00' });
    } catch (error) {
      console.error('[useTwilioCalling] Hangup failed:', error);
      // Even on error, reset state so user can try again
      setStatus({ status: 'ready' });
      updateCallInfo({ status: 'Idle', duration: '00:00' });
    }
  }, [updateCallInfo]);

  const testTokenFetch = useCallback(async () => {
    try {
      setStatus({ status: 'initializing', message: 'Testing token fetch...' });
      const token = await twilioService.fetchToken(companyId);
      setStatus({ status: 'ready', message: `Token fetched! SIP: ${token.sip_number}` });
    } catch (error) {
      console.error('[useTwilioCalling] Token test failed:', error);
      setStatus({ 
        status: 'error', 
        message: error instanceof Error ? error.message : 'Token test failed' 
      });
    }
  }, [companyId]);

  const reset = useCallback(() => {
    twilioService.destroy();
    setIsInitialized(false);
    setSipNumber(null);
    setStatus({ status: 'idle' });
    setCallInfo({ duration: '00:00', status: 'Idle' });
  }, []);

  // Initialize when companyId changes
  useEffect(() => {
    if (companyId) {
      initialize();
    } else {
      reset();
    }

    return () => {
      reset();
    };
  }, [companyId, initialize, reset]);

  // Fallback UI watchdog: if the underlying call is gone, ensure UI resets
  useEffect(() => {
    const id = window.setInterval(() => {
      const call = twilioService.getCurrentCall();
      if (!call && (status.status === 'calling' || status.status === 'connected')) {
        console.log('[useTwilioCalling] Watchdog reset: call is null but UI shows active - resetting');
        setStatus({ status: 'ready' });
        updateCallInfo({ status: 'Idle', duration: '00:00' });
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [status.status, updateCallInfo]);

  return {
    status,
    callInfo,
    sipNumber,
    isInitialized,
    makeCall,
    hangupCall,
    testTokenFetch,
    reset
  };
};
