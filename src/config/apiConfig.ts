/**
 * API Configuration
 * Centralized configuration for all API endpoints
 * Update these values to change API URLs easily
 */

const API_CONFIG = {
  // Base API URL - change this to switch between dev/prod
  BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  
  // WebSocket URL - change this to switch between dev/prod
  WS_URL: import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8000',
  
  // API Endpoints
  ENDPOINTS: {
    TWILIO_TOKEN: '/twilio/token',
    WEBSOCKET_DASHBOARD: '/websocket/dashboard',
  },
  
  // Full API URLs (computed from base URL + endpoints)
  get TWILIO_TOKEN_URL() {
    return `${this.BASE_URL}${this.ENDPOINTS.TWILIO_TOKEN}`;
  },
  
  get WEBSOCKET_DASHBOARD_URL() {
    return `${this.WS_URL}${this.ENDPOINTS.WEBSOCKET_DASHBOARD}`;
  },
};

export default API_CONFIG;

