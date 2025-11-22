import React, { useState } from 'react';
import { useTwilioCalling } from '../hooks/useTwilioCalling';
import { toast } from '../utils/toast';
import { CallBanner } from './CallBanner';
import './OutboundCalling.css';

interface OutboundCallingProps {
  companyId: string;
}

export const OutboundCalling: React.FC<OutboundCallingProps> = ({ companyId }) => {
  const [customerPhone, setCustomerPhone] = useState('08023375311');
  const [localCompanyId, setLocalCompanyId] = useState(companyId);
  
  const {
    status,
    callInfo,
    sipNumber,
    isInitialized,
    calledPhoneNumber,
    makeCall,
    hangupCall,
    testTokenFetch,
    reset
  } = useTwilioCalling(localCompanyId);

  const handleCompanyIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newCompanyId = e.target.value;
    setLocalCompanyId(newCompanyId);
    if (newCompanyId !== companyId) {
      reset();
    }
  };

  const handleMakeCall = async () => {
    if (!customerPhone.trim()) {
      alert('Please enter customer phone number');
      return;
    }

    try {
      await makeCall(customerPhone);
    } catch (error: any) {
      // Better error handling - show actual error message
      const errorMessage = error?.message || 
                          error?.toString() || 
                          (typeof error === 'string' ? error : 'Unknown error');
      alert(`Failed to make call: ${errorMessage}`);
      console.error('Call error details:', error);
    }
  };

  const handleHangup = () => {
    hangupCall();
  };

  const handleTestToken = async () => {
    try {
      await testTokenFetch();
    } catch (error) {
      alert(`Token test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const getStatusClassName = () => {
    return `status status-${status.status}`;
  };

  const getButtonStates = () => {
    const isCalling = status.status === 'calling' || status.status === 'connected';
    const isError = status.status === 'error';
    const isInitializing = status.status === 'initializing';

    return {
      callDisabled: !isInitialized || isCalling || isInitializing || !sipNumber,
      hangupDisabled: !isCalling,
      retryVisible: isError || isInitializing,
      testDisabled: isInitializing
    };
  };

  const buttonStates = getButtonStates();

  const isCallActive = status.status === 'calling' || status.status === 'connected';
  // Show banner whenever we have a phone number
  const showBanner = calledPhoneNumber !== null;

  return (
    <div className="outbound-calling">
      {/* Call Banner - shows when call starts and hides when call ends */}
      {showBanner && (
        <CallBanner
          phoneNumber={calledPhoneNumber!}
          duration={callInfo.duration || '00:00'}
          status={status.status === 'connected' ? 'connected' : 'calling'}
          onHangup={handleHangup}
        />
      )}
      
      <div className="container" style={{ marginTop: isCallActive ? '80px' : '0' }}>
        <a href="/dashboard" className="back-link">← Back to Dashboard</a>
        
        <h1>Outbound Calling</h1>
        
        <div className={`status ${getStatusClassName()}`}>
          {status.message ? `${status.status.toUpperCase()}: ${status.message}` : status.status.toUpperCase()}
        </div>
        
        <div className="form-group">
          <label htmlFor="companyId">Company ID:</label>
          <input
            type="text"
            id="companyId"
            value={localCompanyId}
            onChange={handleCompanyIdChange}
            placeholder="Enter company ID"
          />
        </div>
        
        <div className="form-group">
          <label htmlFor="customerPhone">Customer Phone Number:</label>
          <input
            type="tel"
            id="customerPhone"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="+1234567890"
          />
        </div>
        
        <div className="form-group">
          <label htmlFor="fromNumber">Call From (Company Number):</label>
          <input
            type="text"
            id="fromNumber"
            value={sipNumber || ''}
            readOnly
            placeholder={sipNumber ? sipNumber : 'Loading company number...'}
          />
        </div>
        
        <div className="call-actions">
          <button
            id="call-button"
            className="btn btn-success"
            disabled={buttonStates.callDisabled}
            onClick={handleMakeCall}
          >
            Call Customer
          </button>
          
          <button
            id="hangup-button"
            className="btn btn-danger"
            disabled={buttonStates.hangupDisabled}
            onClick={handleHangup}
          >
            Hang Up
          </button>
          
          {buttonStates.retryVisible && (
            <button
              id="retry-button"
              className="btn btn-warning"
              onClick={() => reset()}
            >
              Retry Connection
            </button>
          )}
          
          <button
            id="test-token-button"
            className="btn btn-info"
            disabled={buttonStates.testDisabled}
            onClick={handleTestToken}
          >
            Test Token Fetch
          </button>
          
          <button
            id="test-toast-button"
            className="btn btn-warning"
            onClick={() => {
              toast.success('Test toast - Call picked up!', 5000);
              setTimeout(() => {
                toast.info('Test toast - Call ended', 5000);
              }, 2000);
            }}
          >
            Test Toast
          </button>
        </div>
        
        {(status.status === 'calling' || status.status === 'connected') && (
          <div className="call-info show">
            <strong>Call Status:</strong> <span id="call-status-detail">{callInfo.status}</span><br />
            <strong>Duration:</strong> <span id="call-duration">{callInfo.duration}</span>
          </div>
        )}
      </div>
    </div>
  );
};


