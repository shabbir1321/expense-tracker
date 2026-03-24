'use client';

import { useState, useEffect, useRef } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { collection, query, where, orderBy, onSnapshot, doc, getDoc, getDocs } from 'firebase/firestore';
import { Receipt, Plus, Edit2, ArrowRight, Users, Share2, Send, Image as ImageIcon } from 'lucide-react';
import AddExpenseModal from '@/components/AddExpenseModal';
import Sidebar from '@/components/Sidebar';
import Link from 'next/link';
import { toPng } from 'html-to-image';
import ShareableBill from '@/components/ShareableBill';

interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string;
  date: string;
  isSplit?: boolean;
}

interface Split {
  id: string;
  amount: number;
  personId: string;
  status: string;
  expenseId: string;
  expenseNote?: string;
}

interface Person {
  id: string;
  name: string;
  phone?: string;
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [splits, setSplits] = useState<Split[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialBalance, setInitialBalance] = useState<number>(0);
  const [peopleMap, setPeopleMap] = useState<{[id: string]: string}>({});
  const [people, setPeople] = useState<Person[]>([]);
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [sharingImage, setSharingImage] = useState<string | null>(null);
  const [mergedTransactions, setMergedTransactions] = useState<any[]>([]);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUser(user);
      } else {
        router.push('/login');
      }
    });

    return () => unsubscribeAuth();
  }, [router]);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'expenses'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const expenseData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Expense[];
      setExpenses(expenseData);
    });

    const sq = query(
      collection(db, 'splits'),
      where('userId', '==', user.uid)
    );

    const unsubscribeSplits = onSnapshot(sq, async (snapshot) => {
      const splitData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Split[];
      
      // Enrich splits with expense notes for sharing
      const expensesQuery = query(collection(db, 'expenses'), where('userId', '==', user.uid));
      const expSnapshot = await getDocs(expensesQuery);
      const expLookup: {[id: string]: any} = {};
      expSnapshot.docs.forEach(d => expLookup[d.id] = d.data());
      
      const enriched = splitData.map(s => ({
        ...s,
        expenseNote: expLookup[s.expenseId]?.note || expLookup[s.expenseId]?.category || 'Expense'
      }));
      
      setSplits(enriched);
      setLoading(false);
    });

    const pq = query(collection(db, 'people'), where('userId', '==', user.uid));
    const unsubscribePeople = onSnapshot(pq, (snapshot) => {
      const pMap: {[id: string]: string} = {};
      const pList: Person[] = [];
      snapshot.docs.forEach(doc => {
        const data = doc.data() as Person;
        pMap[doc.id] = data.name;
        pList.push({ ...data, id: doc.id });
      });
      setPeopleMap(pMap);
      setPeople(pList.sort((a,b) => a.name.localeCompare(b.name)));
    });

    return () => {
      unsubscribe();
      unsubscribeSplits();
      unsubscribePeople();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const fetchSettings = async () => {
      try {
        const settingsRef = doc(db, 'userSettings', `settings_${user.uid}`);
        const snapshot = await getDoc(settingsRef);
        if (snapshot.exists()) {
          setInitialBalance(snapshot.data().initialBalance || 0);
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      }
    };
    fetchSettings();
  }, [user]);

  // Logic to merge expenses and settled splits into a unified transaction list
  useEffect(() => {
    if (!expenses.length && !splits.length) {
      if (!loading) setMergedTransactions([]);
      return;
    }

    const settledSplits = splits.filter(s => s.status === 'settled');
    
    const processedSplits = settledSplits.map(s => ({
      id: s.id,
      amount: s.amount,
      note: `Received from ${peopleMap[s.personId] || 'Someone'}`,
      category: 'Income',
      date: new Date().toISOString().split('T')[0], // Ideally use updatedAt, but this works for now
      type: 'income'
    }));

    const processedExpenses = expenses.map(e => ({
      ...e,
      type: 'expense'
    }));

    const unified = [...processedExpenses, ...processedSplits].sort((a, b) => 
      new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    setMergedTransactions(unified.slice(0, 5));
    setLoading(false);
  }, [expenses, splits, peopleMap, loading]);

  const totalSpent = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const totalReceived = splits.filter(s => s.status === 'settled').reduce((sum, s) => sum + s.amount, 0);
  const pendingSplits = splits.filter(s => s.status === 'pending');
  const totalOwed = pendingSplits.reduce((sum, s) => sum + s.amount, 0);
  const currentBalance = initialBalance - totalSpent + totalReceived;

  const handleEdit = (expense: Expense) => {
    setEditingExpense(expense);
    setIsModalOpen(true);
  };

  const handleReceiveSplit = async (e: React.MouseEvent, splitId: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const { updateDoc, doc, serverTimestamp } = await import('firebase/firestore');
      await updateDoc(doc(db, 'splits', splitId), {
        status: 'settled',
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('Error marking split as received:', error);
    }
  };

  const handleShareWhatsApp = (person: Person, personSplits: Split[], total: number) => {
    const summary = personSplits.map(s => `- ${s.expenseNote}: ₹${s.amount}`).join('\n');
    const message = `Hi ${person.name}, here are your pending split details:\n\n${summary}\n\n*Total Pending: ₹${total.toLocaleString('en-IN')}*\n\nPlease settle them when you can. Thanks!`;
    const phone = person.phone?.replace('+', '') || '';
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleShareAsImage = async (person: Person, personSplits: Split[], total: number) => {
    setSharingImage(person.id);
    setTimeout(async () => {
      const element = document.getElementById('shareable-bill');
      if (!element) {
        setSharingImage(null);
        return;
      }
      try {
        const dataUrl = await toPng(element, { quality: 0.95, backgroundColor: '#0a0a0a' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File([], 'bill.png')] })) {
          const blob = await (await fetch(dataUrl)).blob();
          const file = new File([blob], `Bill-${person.name}.png`, { type: 'image/png' });
          await navigator.share({ files: [file], title: 'Expense Bill', text: `Payment summary for ${person.name}` });
        } else {
          const link = document.createElement('a');
          link.download = `Bill-${person.name}.png`;
          link.href = dataUrl;
          link.click();
          alert('Image downloaded! You can now send it on WhatsApp.');
          window.open(`https://wa.me/${person.phone?.replace('+', '')}`, '_blank');
        }
      } catch (err) {
        console.error('Error sharing image:', err);
      } finally {
        setSharingImage(null);
      }
    }, 100);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ display: 'flex', flex: 1, position: 'relative' }}>
        <Sidebar />

        <main className="main-content" style={{ flex: 1, padding: '1rem', width: '100%', overflowX: 'hidden' }}>
          <div className="container" style={{ padding: 0, width: '100%', maxWidth: '1000px' }}>
            <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', marginBottom: '1.5rem', marginTop: '1rem', minHeight: '60px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
                <img src="/logo.png" alt="Logo" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
                <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Dashboard</h1>
              </div>
              <p className="desktop-only" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Hi, {user?.displayName || user?.email?.split('@')[0]}!</p>
            </header>

            <button className="fab-btn" onClick={() => setIsModalOpen(true)} aria-label="Add Expense">
              <Plus size={28} />
            </button>

            <div className="responsive-grid responsive-grid-4" style={{ marginBottom: '2rem' }}>
              <StatCard label="Current Balance" value={`₹${currentBalance.toLocaleString()}`} trend={`${expenses.length} records`} isPositive={currentBalance > 0} />
              <StatCard label="Total Spent" value={`₹${totalSpent.toLocaleString()}`} trend={`${expenses.length} records`} />
              <StatCard label="Pending Splits" value={`₹${totalOwed.toLocaleString()}`} trend={`${pendingSplits.length} items`} />
              <StatCard label="Total Received" value={`₹${totalReceived.toLocaleString()}`} trend="Credited" isPositive={true} />
            </div>

            <div className="responsive-grid responsive-grid-2" style={{ gap: '1rem' }}>
              <div className="glass" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3>Recent Transactions</h3>
                  <Link href="/transactions" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem', textDecoration: 'none' }}>
                    View All <ArrowRight size={14} />
                  </Link>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {mergedTransactions.map(transaction => (
                    <TransactionItem 
                      key={transaction.id} 
                      category={transaction.category} 
                      note={transaction.note || transaction.category} 
                      amount={(transaction.type === 'income' ? '+' : '-') + `₹${transaction.amount.toLocaleString()}`} 
                      date={transaction.date}
                      onEdit={transaction.type === 'expense' ? () => handleEdit(transaction) : undefined}
                    />
                  ))}
                  {expenses.length === 0 && !loading && <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>No transactions found.</p>}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="glass" style={{ padding: '1.25rem' }}>
                  <h3 style={{ marginBottom: '1.25rem' }}>Pending Splits</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                    {pendingSplits.slice(0, 5).map(split => (
                      <div key={split.id} style={{ fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.75rem' }}>Owed by {peopleMap[split.personId] || 'Someone'}</span>
                          <span style={{ fontWeight: '600', fontSize: '1rem' }}>₹{split.amount.toLocaleString()}</span>
                        </div>
                        <button 
                          onClick={(e) => handleReceiveSplit(e, split.id)}
                          style={{ 
                            background: 'rgba(16, 185, 129, 0.1)', 
                            color: 'var(--success)', 
                            padding: '0.4rem 0.8rem', 
                            borderRadius: '8px', 
                            fontSize: '0.75rem', 
                            fontWeight: '700', 
                            border: '1px solid rgba(16, 185, 129, 0.2)' 
                          }}
                        >
                          Received
                        </button>
                      </div>
                    ))}
                    {pendingSplits.length === 0 && <p style={{ color: 'var(--text-muted)', textAlign: 'center', fontSize: '0.875rem', padding: '1rem 0' }}>No pending split requests.</p>}
                  </div>
                </div>

                <div className="glass" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Users size={18} /> Quick Contacts</h3>
                    <Link href="/people" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', textDecoration: 'none' }}>View All</Link>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {people.slice(0, 4).map(person => {
                      const personSplits = pendingSplits.filter(s => s.personId === person.id);
                      const personTotal = personSplits.reduce((acc, s) => acc + s.amount, 0);
                      return (
                        <div key={person.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.02)', position: 'relative' }}>
                          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--accent-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold' }}>{person.name.charAt(0)}</div>
                            <div>
                              <p style={{ fontWeight: '600', fontSize: '0.9rem' }}>{person.name}</p>
                              <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>₹{personTotal.toLocaleString()} Owed</p>
                            </div>
                          </div>
                          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <button onClick={(e) => { e.stopPropagation(); setActiveShareId(activeShareId === person.id ? null : person.id); }} style={{ width: '36px', height: '36px', borderRadius: '50%', background: activeShareId === person.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.05)', border: '1px solid var(--border-glass)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s' }}>
                              <Share2 size={16} />
                            </button>
                            {activeShareId === person.id && (
                              <div style={{ position: 'absolute', right: '45px', background: 'rgba(20, 20, 25, 0.95)', border: '1px solid var(--border-glass)', borderRadius: '20px', padding: '0.2rem 0.5rem', display: 'flex', gap: '0.5rem', zIndex: 100, backdropFilter: 'blur(10px)', boxShadow: '0 4px 15px rgba(0,0,0,0.5)', whiteSpace: 'nowrap' }}>
                                <button onClick={() => handleShareWhatsApp(person, personSplits, personTotal)} style={{ background: 'none', border: 'none', padding: '0.4rem', color: 'white', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem' }}><Send size={14} color="#25D366" /> Text</button>
                                <div style={{ width: '1px', background: 'var(--border-glass)', height: '12px', alignSelf: 'center' }} />
                                <button onClick={() => handleShareAsImage(person, personSplits, personTotal)} style={{ background: 'none', border: 'none', padding: '0.4rem', color: 'white', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem' }}><ImageIcon size={14} color="var(--accent-primary)" /> Image</button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <AddExpenseModal isOpen={isModalOpen} onClose={() => { setIsModalOpen(false); setEditingExpense(null); }} onSuccess={() => {}} editExpense={editingExpense} />
      
      {sharingImage && (
        <div style={{ position: 'fixed', left: '-9999px', top: 0 }}>
          <ShareableBill 
            personName={people.find(p => p.id === sharingImage)?.name || ''}
            phone={people.find(p => p.id === sharingImage)?.phone || ''}
            splits={pendingSplits.filter(s => s.personId === sharingImage) as any}
            totalOwed={pendingSplits.filter(s => s.personId === sharingImage).reduce((acc, s) => acc + s.amount, 0)}
          />
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, trend, className, isPositive }: { label: string, value: string, trend: string, className?: string, isPositive?: boolean }) {
  return (
    <div className={`glass ${className || ''}`} style={{ padding: '1.25rem' }}>
      <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>{label}</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ fontSize: '1.5rem' }}>{value}</h2>
        <span style={{ fontSize: '0.7rem', fontWeight: '600', color: isPositive === undefined ? (trend.startsWith('+') ? 'var(--error)' : 'var(--success)') : (isPositive ? 'var(--success)' : 'var(--error)') }}>{trend}</span>
      </div>
    </div>
  );
}

function TransactionItem({ category, note, amount, date, onEdit }: { category: string, note: string, amount: string, date: string, onEdit?: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.625rem 0.75rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.02)' }}>
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Receipt size={18} color="var(--text-secondary)" />
        </div>
        <div>
          <p style={{ fontWeight: '600', fontSize: '0.925rem' }}>{note}</p>
          <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{category} • {date}</p>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <span style={{ fontWeight: '700', fontSize: '0.95rem', color: amount.startsWith('-') ? 'var(--text-primary)' : 'var(--success)' }}>{amount}</span>
        {onEdit && (
          <button onClick={onEdit} style={{ color: 'var(--text-muted)', background: 'none' }}>
            <Edit2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
