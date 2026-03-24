'use client';

import { useState, useEffect } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { collection, query, where, orderBy, onSnapshot, deleteDoc, doc, writeBatch, getDocs } from 'firebase/firestore';
import { Receipt, Edit2, Trash2, Search, Filter, Calendar, IndianRupee } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import AddExpenseModal from '@/components/AddExpenseModal';

interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string;
  date: string;
  isSplit?: boolean;
}

export default function TransactionsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [splits, setSplits] = useState<any[]>([]);
  const [peopleMap, setPeopleMap] = useState<{[id: string]: string}>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) setUser(user);
      else router.push('/login');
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

    // Also fetch settled splits
    const sq = query(collection(db, 'splits'), where('userId', '==', user.uid), where('status', '==', 'settled'));
    const unsubscribeSplits = onSnapshot(sq, (snapshot) => {
      setSplits(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    // Fetch people to show who settled
    const fetchPeople = async () => {
      const pSnap = await getDocs(query(collection(db, 'people'), where('userId', '==', user.uid)));
      const pMap: {[id: string]: string} = {};
      pSnap.docs.forEach(d => pMap[d.id] = d.data().name);
      setPeopleMap(pMap);
      setLoading(false);
    };
    fetchPeople();

    return () => {
      unsubscribe();
      unsubscribeSplits();
    };
  }, [user]);

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Are you sure you want to delete this expense? All associated splits will also be removed.')) return;
    
    try {
      // 1. Delete associated splits
      const batch = writeBatch(db);
      const sq = query(collection(db, 'splits'), where('expenseId', '==', id));
      const splitSnapshot = await getDocs(sq);
      splitSnapshot.docs.forEach(doc => batch.delete(doc.ref));
      
      // 2. Delete the expense
      batch.delete(doc(db, 'expenses', id));
      
      await batch.commit();
    } catch (error) {
      console.error('Error deleting expense:', error);
      alert('Failed to delete expense.');
    }
  };

  const handleEdit = (expense: any) => {
    setEditingExpense(expense);
    setIsModalOpen(true);
  };

  const getMergedTransactions = () => {
    const processedSplits = splits.map(s => ({
      id: s.id,
      amount: s.amount,
      note: `Received from ${peopleMap[s.personId] || 'Someone'}`,
      category: 'Income',
      date: new Date().toISOString().split('T')[0],
      type: 'income'
    }));

    const processedExpenses = expenses.map(e => ({
      ...e,
      type: 'expense'
    }));

    return [...processedExpenses, ...processedSplits]
      .filter(t => {
        const matchesSearch = t.note?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              t.category.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = categoryFilter === 'All' || t.category === categoryFilter;
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  };

  const categories = ['All', 'Income', ...new Set(expenses.map(exp => exp.category))];
  const allMerged = getMergedTransactions();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar />

        <main className="main-content" style={{ flex: 1, padding: '1rem', paddingBottom: '100px', width: '100%' }}>
          <div className="container" style={{ padding: 0 }}>
            <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', marginBottom: '1.5rem', marginTop: '1rem', minHeight: '60px' }}>
              <div>
                <h1 style={{ fontSize: '1.5rem' }}>Transactions</h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>History of all your spends</p>
              </div>
            </header>

            <style dangerouslySetInnerHTML={{ __html: `
              @media (min-width: 769px) {
                main { padding: 2rem 3rem !important; }
                header h1 { font-size: 2.25rem !important; }
              }
            `}} />

            {/* Filters */}
            <div className="glass" style={{ padding: '1rem', marginBottom: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '180px', position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input 
                  type="text" 
                  placeholder="Search..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: '100%', padding: '0.625rem 0.875rem 0.625rem 2.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white', outline: 'none', fontSize: '0.9rem' }}
                />
              </div>
              <div style={{ width: '120px', position: 'relative' }}>
                <Filter size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <select 
                  value={categoryFilter} 
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{ width: '100%', padding: '0.625rem 0.75rem 0.625rem 2.25rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white', outline: 'none', appearance: 'none', fontSize: '0.9rem' }}
                >
                  {categories.map(cat => <option key={cat} value={cat} style={{ background: '#16161a' }}>{cat}</option>)}
                </select>
              </div>
            </div>

            <div className="glass" style={{ padding: '1.5rem', minHeight: '400px' }}>
              {loading ? (
                <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
              ) : allMerged.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {allMerged.map(transaction => (
                    <div key={transaction.id} className="transaction-row" style={{ 
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                      padding: '0.75rem 0.875rem', borderRadius: 'var(--radius-sm)', 
                      background: 'rgba(255, 255, 255, 0.02)', border: '1px solid transparent',
                      transition: 'all 0.2s'
                    }}>
                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: transaction.type === 'income' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255, 255, 255, 0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Receipt size={18} color={transaction.type === 'income' ? 'var(--success)' : 'var(--text-secondary)'} />
                        </div>
                        <div>
                          <p style={{ fontWeight: '600', fontSize: '0.925rem', marginBottom: '0.05rem' }}>{transaction.note || transaction.category}</p>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            <span style={{ color: transaction.type === 'income' ? 'var(--success)' : 'var(--text-secondary)' }}>{transaction.category}</span>
                            <span style={{ width: '3px', height: '3px', borderRadius: '50%', background: 'var(--text-muted)' }} />
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}><Calendar size={10} /> {transaction.date}</span>
                            {transaction.type === 'expense' && (transaction as any).isSplit && <span style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--success)', padding: '0.05rem 0.3rem', borderRadius: '3px', fontSize: '0.6rem', fontWeight: '700' }}>SPLIT</span>}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <span style={{ fontWeight: '700', fontSize: '1rem', color: transaction.type === 'income' ? 'var(--success)' : 'white' }}>
                          {transaction.type === 'income' ? '+' : ''}₹{transaction.amount.toLocaleString()}
                        </span>
                        {transaction.type === 'expense' && (
                          <div style={{ display: 'flex', gap: '0.25rem' }}>
                            <button onClick={() => handleEdit(transaction as any)} style={{ padding: '0.3rem', color: 'var(--text-muted)', transition: 'color 0.2s' }} onMouseOver={e=>e.currentTarget.style.color='var(--accent-primary)'} onMouseOut={e=>e.currentTarget.style.color='var(--text-muted)'}>
                              <Edit2 size={16} />
                            </button>
                            <button onClick={() => handleDeleteExpense(transaction.id)} style={{ padding: '0.3rem', color: 'var(--text-muted)', transition: 'color 0.2s' }} onMouseOver={e=>e.currentTarget.style.color='var(--error)'} onMouseOut={e=>e.currentTarget.style.color='var(--text-muted)'}>
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-secondary)' }}>
                  <Receipt size={48} style={{ opacity: 0.1, marginBottom: '1rem' }} />
                  <p>No transactions found matching your criteria.</p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <AddExpenseModal 
        isOpen={isModalOpen} 
        onClose={() => { setIsModalOpen(false); setEditingExpense(null); }} 
        onSuccess={() => {}} 
        editExpense={editingExpense}
      />
    </div>
  );
}
