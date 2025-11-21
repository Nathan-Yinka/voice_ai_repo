import { useEffect } from 'react';
import { OutboundCalling } from './components/OutboundCalling';
import { ToastContainer } from './components/ToastContainer';
import './App.css';

function App() {
  useEffect(() => {
    // Suppress Twilio SDK console logs
    const originalLog = console.log;
    const originalInfo = console.info;
    const originalWarn = console.warn;
    const originalError = console.error;
    const originalDebug = console.debug;

    const shouldSuppress = (args: any[]): boolean => {
      const message = args.join(' ');
      return message.includes('[TwilioVoice]') || 
             message.includes('twilio_voice-sdk') ||
             message.includes('@twilio_voice-sdk');
    };

    console.log = (...args: any[]) => {
      if (!shouldSuppress(args)) {
        originalLog.apply(console, args);
      }
    };

    console.info = (...args: any[]) => {
      if (!shouldSuppress(args)) {
        originalInfo.apply(console, args);
      }
    };

    console.warn = (...args: any[]) => {
      if (!shouldSuppress(args)) {
        originalWarn.apply(console, args);
      }
    };

    console.error = (...args: any[]) => {
      if (!shouldSuppress(args)) {
        originalError.apply(console, args);
      }
    };

    console.debug = (...args: any[]) => {
      if (!shouldSuppress(args)) {
        originalDebug.apply(console, args);
      }
    };

    return () => {
      console.log = originalLog;
      console.info = originalInfo;
      console.warn = originalWarn;
      console.error = originalError;
      console.debug = originalDebug;
    };
  }, []);

  return (
    <div className="App">
      <OutboundCalling companyId="67" />
      <ToastContainer />
    </div>
  );
}

export default App;
