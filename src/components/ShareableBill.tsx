'use client';

import React from 'react';
import { Wallet, Calendar, Receipt } from 'lucide-react';

interface Split {
  id: string;
  expenseNote: string;
  amount: number;
  date: any;
  status: 'pending' | 'settled';
}

interface ShareableBillProps {
  personName: string;
  phone: string;
  splits: Split[];
  totalOwed: number;
}

export default function ShareableBill({ personName, phone, splits, totalOwed }: ShareableBillProps) {
  const pendingSplits = splits.filter(s => s.status === 'pending');
  const dateStr = new Date().toLocaleDateString('en-IN', { 
    day: 'numeric', 
    month: 'short', 
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  return (
    <div id="shareable-bill" style={{
      width: '400px',
      background: '#0a0a0a',
      color: 'white',
      padding: '2.5rem',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      position: 'relative',
      overflow: 'hidden',
      border: '1px solid #333'
    }}>
      {/* Background Decor */}
      <div style={{
        position: 'absolute',
        top: '-100px',
        right: '-100px',
        width: '200px',
        height: '200px',
        background: 'radial-gradient(circle, rgba(99, 102, 241, 0.15) 0%, transparent 70%)',
        zIndex: 0
      }} />

      {/* Header */}
      <div style={{ position: 'relative', zIndex: 1, marginBottom: '2rem', textAlign: 'center' }}>
        <div style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          width: '48px',
          height: '48px',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
          marginBottom: '1rem'
        }}>
          <Receipt size={24} color="white" />
        </div>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', margin: 0, letterSpacing: '-0.02em' }}>Expense App</h1>
        <p style={{ color: '#94a3b8', fontSize: '0.75rem', marginTop: '0.25rem' }}>Payment Summary • {dateStr}</p>
      </div>

      {/* Bill To */}
      <div style={{ position: 'relative', zIndex: 1, marginBottom: '2rem', padding: '1.25rem', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
        <p style={{ color: '#94a3b8', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Bill To</p>
        <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{personName}</h2>
        <p style={{ color: '#6366f1', fontSize: '0.875rem', marginTop: '0.25rem' }}>{phone}</p>
      </div>

      {/* Items */}
      <div style={{ position: 'relative', zIndex: 1, marginBottom: '2rem' }}>
        <p style={{ color: '#94a3b8', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>Pending Items</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {pendingSplits.length > 0 ? pendingSplits.map((split) => (
            <div key={split.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '0.9375rem', margin: 0 }}>{split.expenseNote}</p>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.125rem' }}>
                  {split.date ? new Date(split.date.seconds * 1000).toLocaleDateString() : 'N/A'}
                </p>
              </div>
              <p style={{ fontSize: '1rem', fontWeight: '600', margin: 0 }}>₹{split.amount.toLocaleString('en-IN')}</p>
            </div>
          )) : (
            <p style={{ color: '#64748b', fontSize: '0.875rem', textAlign: 'center', padding: '1rem' }}>No pending splits</p>
          )}
        </div>
      </div>

      {/* Divider */}
      <div style={{ borderTop: '1px dashed #333', marginBottom: '1.5rem' }} />

      {/* Total */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div>
          <p style={{ fontSize: '0.875rem', color: '#94a3b8', margin: 0 }}>Total Amount Due</p>
          <p style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.25rem' }}>Status: Pending</p>
        </div>
        <p style={{ fontSize: '1.75rem', fontWeight: 'bold', color: 'white', margin: 0 }}>
          ₹{totalOwed.toLocaleString('en-IN')}
        </p>
      </div>

      {/* Footer */}
      <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', marginTop: '3rem' }}>
        <p style={{ fontSize: '0.75rem', color: '#475569' }}>Generated via Expense Tracker</p>
      </div>
    </div>
  );
}
