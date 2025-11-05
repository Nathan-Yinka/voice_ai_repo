import React, { useState } from 'react';
import { useTwilioCalling } from '../hooks/useTwilioCalling';
import './OutboundCalling.css';

interface OutboundCallingProps {
  companyId: string;
}

export const OutboundCalling: React.FC<OutboundCallingProps> = ({ companyId }) => {
  const [customerPhone, setCustomerPhone] = useState('08162368347');
  const [localCompanyId, setLocalCompanyId] = useState(companyId);
  
  const {
    status,
    callInfo,
    sipNumber,
    isInitialized,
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
    } catch (error) {
      alert(`Failed to make call: ${error instanceof Error ? error.message : 'Unknown error'}`);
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

  return (
    <div className="outbound-calling">
      <div className="container">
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


