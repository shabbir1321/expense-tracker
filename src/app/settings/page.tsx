'use client';

import { useState, useEffect } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { collection, query, where, getDocs, writeBatch, doc, setDoc, getDoc } from 'firebase/firestore';
import { Settings, Trash2, RefreshCcw, AlertTriangle, CheckCircle2, Wallet, Save, Lock } from 'lucide-react';
import Sidebar from '@/components/Sidebar';

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [initialBalance, setInitialBalance] = useState<string>('');
  const [savingBalance, setSavingBalance] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [isPinEnabled, setIsPinEnabled] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [showPinChange, setShowPinChange] = useState(false);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) setUser(user);
      else router.push('/login');
    });
    return () => unsubscribeAuth();
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const fetchSettings = async () => {
      try {
        const settingsRef = doc(db, 'userSettings', `settings_${user.uid}`);
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          setInitialBalance(settingsSnap.data().initialBalance?.toString() || '');
        }

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          setIsPinEnabled(userSnap.data().isPinEnabled ?? false);
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      }
    };
    fetchSettings();
  }, [user]);

  const saveBalance = async () => {
    if (!user) return;
    setSavingBalance(true);
    setMessage(null);
    try {
      const balanceNum = parseFloat(initialBalance) || 0;
      const settingsRef = doc(db, 'userSettings', `settings_${user.uid}`);
      
      console.log('Attempting save with:', { userId: user.uid, amount: balanceNum, path: settingsRef.path });
      
      await setDoc(settingsRef, {
        userId: user.uid,
        initialBalance: balanceNum,
        updatedAt: new Date()
      }, { merge: true });

      setMessage({ type: 'success', text: 'Initial balance saved successfully!' });
    } catch (error: any) {
      console.error('FAILED TO SAVE BALANCE:', error);
      const errorDetails = { 
        userId: user?.uid, 
        path: user ? `userSettings/settings_${user.uid}` : 'unknown',
        code: error.code,
        message: error.message
      };
      console.error('Diagnostics:', JSON.stringify(errorDetails, null, 2));
      setMessage({ type: 'error', text: `Failed to save balance: ${error.message || 'Check console'}` });
    } finally {
      setSavingBalance(false);
    }
  };

  const togglePin = async () => {
    if (!user) return;
    const nextState = !isPinEnabled;
    try {
      await setDoc(doc(db, 'users', user.uid), { isPinEnabled: nextState }, { merge: true });
      setIsPinEnabled(nextState);
      setMessage({ type: 'success', text: `PIN security ${nextState ? 'enabled' : 'disabled'}!` });
    } catch (error: any) {
      setMessage({ type: 'error', text: 'Failed to update security settings.' });
    }
  };

  const updatePin = async () => {
    if (!user || newPin.length !== 4) return;
    try {
      await setDoc(doc(db, 'users', user.uid), { pin: newPin }, { merge: true });
      setMessage({ type: 'success', text: 'PIN updated successfully!' });
      setShowPinChange(false);
      setNewPin('');
    } catch (error: any) {
      setMessage({ type: 'error', text: 'Failed to update PIN.' });
    }
  };

  const handleResetData = async () => {
    if (!user) return;
    if (!confirm('Are you sure? This will delete all your expenses, splits, and contacts. This cannot be undone.')) return;

    setLoading(true);
    try {
      const collections = ['expenses', 'splits', 'people', 'userSettings'];
      const batch = writeBatch(db);

      for (const collName of collections) {
        const q = query(collection(db, collName), where('userId', '==', user.uid));
        const snapshot = await getDocs(q);
        snapshot.docs.forEach((d) => batch.delete(d.ref));
      }

      await batch.commit();
      setInitialBalance('');
      setMessage({ type: 'success', text: 'All data has been reset successfully.' });
    } catch (error) {
      console.error('Error resetting data:', error);
      setMessage({ type: 'error', text: 'Failed to reset data. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar />

        <main className="main-content" style={{ flex: 1, padding: '1rem', width: '100%' }}>
          <div className="container" style={{ padding: 0 }}>
            <header style={{ marginBottom: '2rem', marginTop: '1rem' }}>
              <h1 style={{ fontSize: '1.75rem' }}>Settings</h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Configure your preferences and manage data</p>
            </header>

            <style dangerouslySetInnerHTML={{ __html: `
              @media (min-width: 769px) {
                main { padding: 2rem 3rem !important; }
                header h1 { font-size: 2.25rem !important; }
                header { margin-bottom: 3rem !important; margin-top: 0 !important; }
              }
            `}} />

            <div className="responsive-grid" style={{ gap: '2rem' }}>
              
              {/* Profile Card */}
              <div className="glass" style={{ padding: '2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--accent-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', fontWeight: 'bold' }}>
                    {user?.email?.[0].toUpperCase() || 'U'}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.25rem' }}>Account</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{user?.email || 'User Account'}</p>
                  </div>
                </div>
              </div>

              {/* Initial Balance */}
              <div className="glass" style={{ padding: '2rem' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Wallet size={20} color="var(--accent-primary)" /> Initial Balance
                </h3>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                  Set your starting amount. We'll use this to calculate your available balance based on expenses.
                </p>
                <div style={{ display: 'flex', gap: '1rem', maxWidth: '400px' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>₹</span>
                    <input 
                      type="number" 
                      value={initialBalance}
                      onChange={(e) => setInitialBalance(e.target.value)}
                      placeholder="0.00"
                      style={{ width: '100%', padding: '0.875rem 1rem 0.875rem 2.25rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white' }}
                    />
                  </div>
                  <button 
                    onClick={saveBalance}
                    disabled={savingBalance}
                    className="btn-primary" 
                    style={{ padding: '0.875rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                  >
                    <Save size={18} /> {savingBalance ? 'Saving...' : 'Save'}
                  </button>
                </div>
                {message && (
                  <div style={{ marginTop: '1rem', padding: '0.75rem 1rem', borderRadius: '8px', background: message.type === 'success' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: message.type === 'success' ? 'var(--success)' : 'var(--error)', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem', border: `1px solid ${message.type === 'success' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}` }}>
                    {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    {message.text}
                  </div>
                )}
              </div>



              {/* Danger Zone */}
              <div className="glass" style={{ padding: '2rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--error)' }}>
                  <AlertTriangle size={20} /> Danger Zone
                </h3>
                <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                  Permanently delete all data associated with your account.
                </p>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  <button 
                    onClick={handleResetData}
                    disabled={loading}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.875rem 1.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(239, 68, 68, 0.08)', color: 'var(--error)', border: '1px solid rgba(239, 68, 68, 0.2)', fontWeight: '600', fontSize: '0.875rem', cursor: loading ? 'not-allowed' : 'pointer' }}
                  >
                    <RefreshCcw size={18} className={loading ? 'animate-spin' : ''} /> Reset All Data
                  </button>
                  <button 
                    onClick={() => auth.signOut()}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.875rem 1.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-glass)', fontWeight: '600', fontSize: '0.875rem' }}
                  >
                    Logout
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <style jsx global>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
}
