'use client';

import { useState, useEffect } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Lock, Wallet, ArrowRight } from 'lucide-react';

export default function PinOverlay({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [userPin, setUserPin] = useState<string | null>(null);
  const [isPinEnabled, setIsPinEnabled] = useState(false);
  const [inputPin, setInputPin] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currUser) => {
      setUser(currUser);
      if (currUser) {
        try {
          const userDoc = await getDoc(doc(db, 'users', currUser.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setUserPin(data.pin || null);
            setIsPinEnabled(data.isPinEnabled ?? false);
            
            // Check session storage
            const sessionVerified = sessionStorage.getItem(`pin_verified_${currUser.uid}`);
            if (sessionVerified === 'true') {
              setIsVerified(true);
            }
          }
        } catch (err) {
          console.error('Error fetching user security settings:', err);
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleVerify = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (inputPin === userPin) {
      setIsVerified(true);
      if (user) {
        sessionStorage.setItem(`pin_verified_${user.uid}`, 'true');
      }
      setError(false);
    } else {
      setError(true);
      setInputPin('');
      // Shake animation effect could be added here
    }
  };

  useEffect(() => {
    if (inputPin.length === 4) {
      handleVerify();
    }
  }, [inputPin]);

  if (loading) return null;

  // If not logged in, or PIN is disabled, or no PIN set, or already verified
  if (!user || !isPinEnabled || !userPin || isVerified) {
    return <>{children}</>;
  }

  return (
    <div style={{ 
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
      background: 'var(--bg-primary)', zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem'
    }}>
      <div className="glass" style={{ width: '100%', maxWidth: '360px', padding: '3rem 2rem', textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
          <div style={{ padding: '0.75rem', borderRadius: '12px', background: 'var(--accent-gradient)' }}>
            <Lock size={32} color="white" />
          </div>
        </div>

        <h2 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Security PIN</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '2.5rem' }}>Enter your 4-digit PIN to continue</p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginBottom: '2rem' }}>
          {[0, 1, 2, 3].map((i) => (
            <div 
              key={i} 
              style={{ 
                width: '14px', height: '14px', borderRadius: '50%',
                background: inputPin.length > i ? 'var(--accent-primary)' : 'rgba(255,255,255,0.1)',
                border: error ? '1px solid var(--error)' : '1px solid var(--border-glass)',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: inputPin.length > i ? '0 0 10px var(--accent-primary)' : 'none'
              }}
            />
          ))}
        </div>

        {error && (
          <p style={{ color: 'var(--error)', fontSize: '0.8rem', marginBottom: '1.5rem' }}>Incorrect PIN. Please try again.</p>
        )}

        <input 
          type="text" 
          inputMode="numeric" 
          autoFocus 
          maxLength={4} 
          value={inputPin}
          onChange={(e) => setInputPin(e.target.value.replace(/\D/g, ''))}
          style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
        />

        {/* Custom Number Pad for Mobile */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '2rem' }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button 
              key={num}
              onClick={() => inputPin.length < 4 && setInputPin(prev => prev + num)}
              style={{ 
                width: '100%', aspectRatio: '1/1', borderRadius: '50%', 
                background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)',
                color: 'white', fontSize: '1.25rem', fontWeight: '600'
              }}
              onMouseDown={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
              onMouseUp={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
            >
              {num}
            </button>
          ))}
          <div />
          <button 
            onClick={() => inputPin.length < 4 && setInputPin(prev => prev + '0')}
            style={{ 
              width: '100%', aspectRatio: '1/1', borderRadius: '50%', 
              background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)',
              color: 'white', fontSize: '1.25rem', fontWeight: '600'
            }}
          >
            0
          </button>
          <button 
            onClick={() => setInputPin(prev => prev.slice(0, -1))}
            style={{ 
              width: '100%', aspectRatio: '1/1', borderRadius: '50%', 
              background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)',
              color: 'var(--text-muted)', fontSize: '0.875rem'
            }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
