import { useState, useEffect, useCallback } from 'react';
import { twilioService } from '../services/twilioService';
import { useActiveCallsWebSocket } from './useActiveCallsWebSocket';
import { toast } from '../utils/toast';
import type { CallStatus, CallInfo } from '../types/twilio';

export const useTwilioCalling = (companyId: string) => {
  const [status, setStatus] = useState<CallStatus>({ status: 'idle' });
  const [callInfo, setCallInfo] = useState<CallInfo>({ duration: '00:00', status: 'Idle' });
  const [sipNumber, setSipNumber] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [calledPhoneNumber, setCalledPhoneNumber] = useState<string | null>(null);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);
  
  // Connect to websocket to track active calls (for UI state, not for toasts)
  const { isCallActive, isConnected: wsConnected } = useActiveCallsWebSocket(companyId, calledPhoneNumber);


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
          // Start timer only when call is actually answered
          setCallStartTime(Date.now());
          // Show toast when call is picked up
          toast.success('Call picked up!', 3000);
        },
        onDisconnect: () => {
          setStatus({ status: 'ready' });
          updateCallInfo({ status: 'Idle', duration: '00:00' });
          // Delay clearing phone number to allow banner to stay visible briefly
          setTimeout(() => {
            setCalledPhoneNumber(null);
            setCallStartTime(null);
          }, 500);
          // Show toast when call ends
          toast.info('Call ended', 3000);
        },
        onError: (err) => {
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
      updateCallInfo({ status: 'Calling...', duration: '00:00' });
      // Set phone number to show banner
      setCalledPhoneNumber(customerPhone);
      // Don't start timer yet - wait for call to be answered (onConnect)
      
      await twilioService.makeCall(customerPhone, sipNumber);
      // Stay in 'calling' state; we'll flip to 'connected' from onConnect
      
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : 'Call failed';
      
      // If JWT is invalid, try to re-initialize
      if (errorMessage.includes('JWT is invalid') || errorMessage.includes('[31204]')) {
        setStatus({ 
          status: 'error', 
          message: 'Token expired. Re-initializing...' 
        });
        
        // Try to re-initialize
        try {
          await initialize();
          // After re-initialization, try the call again
          await twilioService.makeCall(customerPhone, sipNumber!);
          return; // Success, don't throw
        } catch (reinitError) {
          setStatus({ 
            status: 'error', 
            message: 'Failed to refresh token. Please refresh the page.' 
          });
        }
      } else {
        setStatus({ 
          status: 'error', 
          message: errorMessage
        });
      }
      
      setCalledPhoneNumber(null);
      setCallStartTime(null);
      throw error;
    }
  }, [isInitialized, sipNumber, updateCallInfo, initialize]);

  const hangupCall = useCallback(() => {
    try {
      twilioService.hangupCall();
      setStatus({ status: 'ready' });
      updateCallInfo({ status: 'Idle', duration: '00:00' });
      setCalledPhoneNumber(null);
      setCallStartTime(null);
    } catch (error) {
      setStatus({ status: 'ready' });
      updateCallInfo({ status: 'Idle', duration: '00:00' });
      setCalledPhoneNumber(null);
      setCallStartTime(null);
    }
  }, [updateCallInfo]);

  const testTokenFetch = useCallback(async () => {
    try {
      setStatus({ status: 'initializing', message: 'Testing token fetch...' });
      const token = await twilioService.fetchToken(companyId);
      setStatus({ status: 'ready', message: `Token fetched! SIP: ${token.sip_number}` });
    } catch (error) {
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
    setCalledPhoneNumber(null);
    setCallStartTime(null);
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

  // Watchdog: Check if call is still active via websocket
  // If we called a number and it's no longer in the active calls list, the call has ended
  useEffect(() => {
    if (!calledPhoneNumber || !wsConnected) {
      return; // No call to track or websocket not connected
    }

    // Only check if we're in calling or connected state
    if (status.status !== 'calling' && status.status !== 'connected') {
      return;
    }

    // If the call is no longer active according to the server, reset UI
    // But don't clear phone number immediately - let onDisconnect handle it
    if (!isCallActive) {
      setStatus({ status: 'ready' });
      updateCallInfo({ status: 'Idle', duration: '00:00' });
      // Don't clear phone number here - onDisconnect will handle it
    }
  }, [isCallActive, calledPhoneNumber, wsConnected, status.status, updateCallInfo]);

  // Update call duration every second when call is connected (answered)
  useEffect(() => {
    // Only start timer when call is connected (answered), not when just calling
    if (!callStartTime || status.status !== 'connected') {
      return;
    }

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
      const minutes = Math.floor(elapsed / 60);
      const seconds = elapsed % 60;
      const formattedDuration = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      updateCallInfo({ duration: formattedDuration });
    }, 1000);

    return () => clearInterval(interval);
  }, [callStartTime, status.status, updateCallInfo]);

  // Fallback UI watchdog: if the underlying call is gone, ensure UI resets
  useEffect(() => {
    if (status.status !== 'calling' && status.status !== 'connected') {
      return; // Only check when in call state
    }
    
    const id = window.setInterval(() => {
      const call = twilioService.getCurrentCall();
      if (!call && (status.status === 'calling' || status.status === 'connected')) {
        setStatus({ status: 'ready' });
        updateCallInfo({ status: 'Idle', duration: '00:00' });
        // Don't clear phone number here - onDisconnect will handle it
        setCallStartTime(null);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [status.status, updateCallInfo]);

  const muteCall = useCallback((shouldMute: boolean = true) => {
    try {
      twilioService.muteCall(shouldMute);
    } catch (error) {
      // Handle error silently or show toast
    }
  }, []);

  const toggleMute = useCallback(() => {
    try {
      const isMuted = twilioService.isCallMuted();
      twilioService.muteCall(!isMuted);
      return !isMuted; // Return new mute state
    } catch (error) {
      return false;
    }
  }, []);

  const sendDigits = useCallback((digits: string) => {
    try {
      twilioService.sendDigits(digits);
    } catch (error) {
      throw new Error('Failed to send digits');
    }
  }, []);

  const getCallStatus = useCallback(() => {
    return twilioService.getCallStatus();
  }, []);

  const getCallSid = useCallback(() => {
    return twilioService.getCallSid();
  }, []);

  const isCallMuted = useCallback(() => {
    return twilioService.isCallMuted();
  }, []);

  return {
    status,
    callInfo,
    sipNumber,
    isInitialized,
    calledPhoneNumber,
    makeCall,
    hangupCall,
    muteCall,
    toggleMute,
    isCallMuted,
    sendDigits,
    getCallStatus,
    getCallSid,
    testTokenFetch,
    reset
  };
};
