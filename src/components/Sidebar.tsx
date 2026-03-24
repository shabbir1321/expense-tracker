'use client';

import { auth } from '@/lib/firebase';
import { signOut } from 'firebase/auth';
import { useRouter, usePathname } from 'next/navigation';
import { Wallet, LayoutDashboard, Receipt, Users, Settings, LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/');
  };

  const navLinks = [
    { href: '/dashboard', label: 'Home', icon: <LayoutDashboard size={20} />, iconMobile: <LayoutDashboard size={24} /> },
    { href: '/transactions', label: 'Trans.', icon: <Receipt size={20} />, iconMobile: <Receipt size={24} /> },
    { href: '/people', label: 'People', icon: <Users size={20} />, iconMobile: <Users size={24} /> },
    { href: '/settings', label: 'Settings', icon: <Settings size={20} />, iconMobile: <Settings size={24} /> },
  ];

  return (
    <>
      {/* Mobile Hamburger Button */}
      <button 
        className="hamburger-btn" 
        onClick={() => setIsMobileMenuOpen(true)}
        aria-label="Open Menu"
      >
        <Menu size={24} />
      </button>

      {/* Mobile Menu Slide-over */}
      <div 
        className={`mobile-menu-overlay ${isMobileMenuOpen ? 'open' : ''}`} 
        onClick={() => setIsMobileMenuOpen(false)}
      />
      <div className={`mobile-menu-panel ${isMobileMenuOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '0.25rem', borderRadius: '10px', background: 'var(--accent-gradient)', overflow: 'hidden' }}>
              <img src="/logo.png" alt="Logo" style={{ width: '30px', height: '30px', borderRadius: '8px' }} />
            </div>
            <span style={{ fontSize: '1.1rem', fontWeight: '800' }}>Expense Tracker</span>
          </div>
          <button onClick={() => setIsMobileMenuOpen(false)} style={{ color: 'var(--text-secondary)' }}>
            <X size={24} />
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
          {navLinks.map((link) => (
            <Link 
              key={link.href} 
              href={link.href} 
              style={{ textDecoration: 'none' }}
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <NavItem 
                icon={link.icon} 
                label={link.label === 'Home' ? 'Dashboard' : link.label === 'Trans.' ? 'Transactions' : link.label === 'People' ? 'Groups & Contacts' : 'Settings'} 
                active={pathname === link.href} 
              />
            </Link>
          ))}
        </nav>

        <button 
          onClick={() => {
            handleLogout();
            setIsMobileMenuOpen(false);
          }}
          style={{ 
            marginTop: 'auto', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.75rem', 
            color: 'var(--text-secondary)',
            padding: '1rem',
            borderRadius: 'var(--radius-sm)',
            background: 'none'
          }}
        >
          <LogOut size={20} />
          Logout
        </button>
      </div>

      {/* Desktop Sidebar */}
      <aside className="glass desktop-only" style={{ width: '280px', margin: '1.25rem', borderRadius: 'var(--radius-lg)', padding: '2.5rem', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '3.5rem' }}>
          <div style={{ padding: '0.25rem', borderRadius: '10px', background: 'var(--accent-gradient)', overflow: 'hidden' }}>
            <img src="/logo.png" alt="Logo" style={{ width: '40px', height: '40px', borderRadius: '8px' }} />
          </div>
          <span style={{ fontSize: '1.25rem', fontWeight: '800', letterSpacing: '-0.025em' }}>Expense Tracker</span>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1 }}>
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} style={{ textDecoration: 'none' }}>
              <NavItem icon={link.icon} label={link.label === 'Home' ? 'Dashboard' : link.label === 'Trans.' ? 'Transactions' : link.label === 'People' ? 'Groups & Contacts' : 'Settings'} active={pathname === link.href} />
            </Link>
          ))}
        </nav>

        <button 
          onClick={handleLogout}
          style={{ 
            marginTop: 'auto', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.75rem', 
            color: 'var(--text-secondary)',
            padding: '1rem',
            borderRadius: 'var(--radius-sm)',
            transition: 'all 0.2s',
            background: 'none'
          }}
          onMouseOver={(e) => e.currentTarget.style.color = 'var(--error)'}
          onMouseOut={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}
        >
          <LogOut size={20} />
          Logout
        </button>
      </aside>

    </>
  );
}

function NavItem({ icon, label, active = false }: { icon: React.ReactNode, label: string, active?: boolean }) {
  return (
    <div style={{ 
      display: 'flex', 
      alignItems: 'center', 
      gap: '0.75rem', 
      padding: '0.875rem 1.25rem', 
      borderRadius: 'var(--radius-md)',
      background: active ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
      fontWeight: active ? '600' : '400',
      cursor: 'pointer',
      transition: 'all 0.2s'
    }}>
      <span style={{ color: active ? 'var(--accent-primary)' : 'inherit' }}>{icon}</span>
      {label}
    </div>
  );
}
