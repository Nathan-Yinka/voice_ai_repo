import React from 'react';
import './CallBanner.css';

interface CallBannerProps {
  phoneNumber: string;
  duration: string;
  status: 'calling' | 'connected';
  onHangup: () => void;
}

export const CallBanner: React.FC<CallBannerProps> = ({ 
  phoneNumber, 
  duration, 
  status,
  onHangup 
}) => {
  const formatPhoneNumber = (phone: string): string => {
    // Remove all non-digit characters
    const digits = phone.replace(/\D/g, '');
    
    // Format based on length
    if (digits.length === 11 && digits.startsWith('0')) {
      // Nigerian format: 08023375311 -> 080 233 75311
      return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    } else if (digits.length === 10) {
      // 10 digits: 1234567890 -> (123) 456-7890
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 10) {
      // International: +1234567890 -> +1 (234) 567-890
      const countryCode = digits.slice(0, -10);
      const rest = digits.slice(-10);
      return `+${countryCode} (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6)}`;
    }
    
    // Return as-is if can't format
    return phone;
  };

  return (
    <div className="call-banner">
      <div className="call-banner-content">
        <div className="call-banner-info">
          <div className="call-banner-phone">
            <span className="call-banner-label">Calling:</span>
            <span className="call-banner-number">{formatPhoneNumber(phoneNumber)}</span>
          </div>
          <div className="call-banner-duration">
            <span className="call-banner-label">Duration:</span>
            <span className="call-banner-time">{duration}</span>
          </div>
        </div>
        <div className="call-banner-status">
          <span className={`call-status-indicator ${status}`}>
            {status === 'calling' ? 'Ringing...' : 'Connected'}
          </span>
        </div>
        <button 
          className="call-banner-hangup"
          onClick={onHangup}
          aria-label="End call"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 9C10.34 9 9 10.34 9 12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12C15 10.34 13.66 9 12 9ZM12 17C9.24 17 7 14.76 7 12C7 9.24 9.24 7 12 7C14.76 7 17 9.24 17 12C17 14.76 14.76 17 12 17ZM12 4.5C7 4.5 2.73 7.61 1 12C2.73 16.39 7 19.5 12 19.5C17 19.5 21.27 16.39 23 12C21.27 7.61 17 4.5 12 4.5Z" fill="currentColor"/>
          </svg>
          End Call
        </button>
      </div>
    </div>
  );
};

