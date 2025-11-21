import { useEffect, useRef, useState, useCallback } from 'react';
import API_CONFIG from '../config/apiConfig';

interface ActiveCall {
  track_id: string;
  customer_phone?: string;
  from_number?: string;
  call_type?: 'incoming' | 'outgoing';
  status?: string;
  [key: string]: any;
}

interface CallListUpdate {
  type: 'call_list_update';
  data: {
    calls: ActiveCall[];
  };
}

interface ActiveCallsResponse {
  type: 'active_calls' | 'active_calls_response';
  data: {
    calls: ActiveCall[];
  };
}

interface OutboundCall {
  type: 'outbound_call';
  data: {
    track_id: string;
    customer_phone: string;
    from_number: string;
    call_sid: string;
    status: string;
    timestamp: number;
    [key: string]: any;
  };
}

interface CallStatusUpdate {
  type: 'call_status_update';
  data: {
    track_id: string;
    status: string;
    timestamp: number;
    [key: string]: any;
  };
}

interface CallEnded {
  type: 'call_ended';
  data: {
    track_id: string;
    reason: string;
    status: string;
    duration?: number;
    timestamp: number;
    [key: string]: any;
  };
}

type WebSocketMessage = CallListUpdate | ActiveCallsResponse | OutboundCall | CallStatusUpdate | CallEnded;

export const useActiveCallsWebSocket = (companyId: string, calledPhoneNumber: string | null) => {
  const [activeCalls, setActiveCalls] = useState<ActiveCall[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;
  const isConnectingRef = useRef(false);
  const previousCallsRef = useRef<ActiveCall[]>([]);

  const connect = useCallback(() => {
    if (!companyId) {
      return;
    }

    // Prevent multiple simultaneous connection attempts
    if (isConnectingRef.current) {
      return;
    }

    // Close existing connection if any (only if not already closed)
    if (wsRef.current) {
      const currentState = wsRef.current.readyState;
      if (currentState === WebSocket.CONNECTING || currentState === WebSocket.OPEN) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }

    // Use WebSocket URL from config
    const wsUrl = `${API_CONFIG.WEBSOCKET_DASHBOARD_URL}/${companyId}`;

    isConnectingRef.current = true;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        reconnectAttempts.current = 0;
        isConnectingRef.current = false;

        // Request active calls on connect
        try {
          ws.send(JSON.stringify({ type: 'get_active_calls' }));
        } catch (error) {
          // Ignore send errors
        }
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);

          // Only listen to call_list_update and active_calls/active_calls_response
          if (message.type === 'call_list_update' || message.type === 'active_calls' || message.type === 'active_calls_response') {
            const calls = message.data.calls || [];
            previousCallsRef.current = calls;
            setActiveCalls(calls);
          }
        } catch (error) {
          // Ignore parse errors
        }
      };

      ws.onerror = () => {
        setIsConnected(false);
        isConnectingRef.current = false;
      };

      ws.onclose = (event) => {
        setIsConnected(false);
        isConnectingRef.current = false;

        // Don't reconnect if it was a clean close or if we manually closed it
        if (event.code === 1000 || event.code === 1001) {
          return;
        }

        // Attempt to reconnect (only if not manually disconnected)
        if (reconnectAttempts.current < maxReconnectAttempts && wsRef.current === ws) {
          reconnectAttempts.current++;
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        }
      };
    } catch (error) {
      setIsConnected(false);
      isConnectingRef.current = false;
    }
  }, [companyId]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
    setActiveCalls([]);
  }, []);

  // Check if the called phone number is in the active calls list
  const isCallActive = useCallback((): boolean => {
    if (!calledPhoneNumber) {
      return false;
    }

    // Normalize phone number for comparison (remove +, spaces, etc.)
    const normalizePhone = (phone: string) => {
      return phone.replace(/[\s+\-()]/g, '');
    };

    const normalizedCalled = normalizePhone(calledPhoneNumber);

    return activeCalls.some(call => {
      // Check if this is an outbound call matching our number
      if (call.call_type === 'outgoing' && call.customer_phone) {
        const normalizedCallPhone = normalizePhone(call.customer_phone);
        return normalizedCallPhone === normalizedCalled;
      }
      return false;
    });
  }, [activeCalls, calledPhoneNumber]);

  // Connect on mount and when companyId changes
  useEffect(() => {
    if (!companyId) {
      return;
    }

    // Small delay to prevent immediate disconnect in React StrictMode
    const connectTimeout = setTimeout(() => {
      connect();
    }, 100);

    // Cleanup on unmount or when companyId changes
    return () => {
      clearTimeout(connectTimeout);
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]); // Only depend on companyId to avoid infinite loops

 // Reset when prop changes

  return {
    activeCalls,
    isConnected,
    isCallActive: isCallActive(),
    reconnect: connect,
    disconnect
  };
};

