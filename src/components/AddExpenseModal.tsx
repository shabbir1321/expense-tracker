import { useState, useEffect, useMemo } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, updateDoc, doc, deleteDoc, writeBatch } from 'firebase/firestore';
import { X, IndianRupee, Tag, FileText, Calendar, Plus, Users, CheckSquare, Square, Save, Calculator, Divide } from 'lucide-react';

interface Person {
  id: string;
  name: string;
}

interface CustomSplits {
  [personId: string]: string;
}

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editExpense?: {
    id: string;
    amount: number;
    category: string;
    note: string;
    date: string;
    isSplit?: boolean;
  } | null;
}

const CATEGORIES = [
  'Food & Dining', 'Transport', 'Shopping', 'Bills', 
  'Entertainment', 'Travel', 'Health', 'Groceries', 'Other'
];

export default function AddExpenseModal({ isOpen, onClose, onSuccess, editExpense }: AddExpenseModalProps) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Other');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  
  // Split logic state
  const [isSplit, setIsSplit] = useState(false);
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [customSplits, setCustomSplits] = useState<CustomSplits>({});
  const [initialSplitsFetched, setInitialSplitsFetched] = useState(false);

  useEffect(() => {
    if (isOpen && auth.currentUser) {
      const fetchPeople = async () => {
        const q = query(collection(db, 'people'), where('userId', '==', auth.currentUser?.uid));
        const snapshot = await getDocs(q);
        setPeople(snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name })));
      };
      fetchPeople();

      if (editExpense) {
        setAmount(editExpense.amount.toString());
        setCategory(editExpense.category);
        setNote(editExpense.note || '');
        setDate(editExpense.date);
        setIsSplit(!!editExpense.isSplit);

        if (editExpense.isSplit && !initialSplitsFetched) {
          const fetchSplits = async () => {
             const q = query(
               collection(db, 'splits'), 
               where('expenseId', '==', editExpense.id),
               where('userId', '==', auth.currentUser?.uid)
             );
             const snapshot = await getDocs(q);
             const personIds: string[] = [];
             const customVals: CustomSplits = {};
             
             // Check if it was an equal or custom split
             // Implementation detail: we'll check if any split amount differs significantly from (total/count)
             // or just check if it was explicitly flagged (not in schema yet, so we assume custom if fetched)
             snapshot.docs.forEach(doc => {
               const data = doc.data();
               personIds.push(data.personId);
               customVals[data.personId] = data.amount.toString();
             });
             
             setSelectedPeople(personIds);
             setCustomSplits(customVals);
             // Logic to determine splitType based on amounts
             const totalAmount = editExpense.amount;
             const splitCount = personIds.length + 1;
             const expectedEqual = totalAmount / splitCount;
             const isEqual = snapshot.docs.every(d => Math.abs(d.data().amount - expectedEqual) < 0.01);
             
             setSplitType(isEqual ? 'equal' : 'custom');
             setInitialSplitsFetched(true);
          };
          fetchSplits();
        }
      } else {
        // Reset for "Add" mode
        setAmount('');
        setCategory('Other');
        setNote('');
        setDate(new Date().toISOString().split('T')[0]);
        setIsSplit(false);
        setSplitType('equal');
        setSelectedPeople([]);
        setCustomSplits({});
        setInitialSplitsFetched(false);
      }
    }
  }, [isOpen, editExpense]);

  // Derived share for the user
  const userShare = useMemo(() => {
    const total = parseFloat(amount) || 0;
    if (splitType === 'equal') {
      return total / (selectedPeople.length + 1);
    } else {
      const otherTotal = Object.entries(customSplits)
        .filter(([id]) => selectedPeople.includes(id))
        .reduce((sum, [_, val]) => sum + (parseFloat(val) || 0), 0);
      return Math.max(0, total - otherTotal);
    }
  }, [amount, splitType, selectedPeople, customSplits]);

  const isInvalidCustom = useMemo(() => {
    if (splitType !== 'custom' || !amount) return false;
    const total = parseFloat(amount);
    const otherTotal = Object.entries(customSplits)
      .filter(([id]) => selectedPeople.includes(id))
      .reduce((sum, [_, val]) => sum + (parseFloat(val) || 0), 0);
    return otherTotal > total;
  }, [amount, splitType, selectedPeople, customSplits]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !auth.currentUser || isInvalidCustom) return;

    setLoading(true);
    try {
      const parsedAmount = parseFloat(amount);
      const expenseData: any = {
        userId: auth.currentUser.uid,
        amount: parsedAmount,
        category,
        note,
        date,
        isSplit,
        updatedAt: serverTimestamp(),
      };

      let expenseId = '';
      if (editExpense) {
        expenseId = editExpense.id;
        await updateDoc(doc(db, 'expenses', expenseId), expenseData);
      } else {
        expenseData.createdAt = serverTimestamp();
        const expenseRef = await addDoc(collection(db, 'expenses'), expenseData);
        expenseId = expenseRef.id;
      }

      // Handle Splits
      const batch = writeBatch(db);
      const q = query(
        collection(db, 'splits'), 
        where('expenseId', '==', expenseId),
        where('userId', '==', auth.currentUser.uid)
      );
      const existingSplits = await getDocs(q);
      existingSplits.docs.forEach(doc => batch.delete(doc.ref));

      if (isSplit && selectedPeople.length > 0) {
        const equalSplitAmount = parsedAmount / (selectedPeople.length + 1);
        
        selectedPeople.forEach(personId => {
          const splitRef = doc(collection(db, 'splits'));
          const personAmount = splitType === 'equal' 
            ? equalSplitAmount 
            : (parseFloat(customSplits[personId]) || 0);

          batch.set(splitRef, {
            expenseId,
            personId,
            amount: personAmount,
            status: 'pending',
            userId: auth.currentUser?.uid,
            createdAt: serverTimestamp()
          });
        });
      }

      await batch.commit();
      onSuccess();
      onClose();
      if (!editExpense) {
        setAmount('');
        setCategory('Other');
        setNote('');
        setIsSplit(false);
        setSplitType('equal');
        setSelectedPeople([]);
        setCustomSplits({});
      }
    } catch (error: any) {
      console.error('Detailed Error saving expense:', error);
      alert(`Failed to save expense: ${error.message || 'Unknown error'}. Please try again.`);
    } finally {
      setLoading(false);
    }
  };

  const togglePerson = (id: string) => {
    setSelectedPeople(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const handleCustomSplitChange = (personId: string, val: string) => {
    setCustomSplits(prev => ({ ...prev, [personId]: val }));
  };

  const handleNoteChange = (val: string) => {
    setNote(val);
    if (!editExpense) {
      const lowerNote = val.toLowerCase();
      if (lowerNote.includes('pizza') || lowerNote.includes('dinner') || lowerNote.includes('food')) setCategory('Food & Dining');
      else if (lowerNote.includes('uber') || lowerNote.includes('ola') || lowerNote.includes('petrol')) setCategory('Transport');
      else if (lowerNote.includes('amazon') || lowerNote.includes('flipkart') || lowerNote.includes('shop')) setCategory('Shopping');
      else if (lowerNote.includes('rent') || lowerNote.includes('electricity') || lowerNote.includes('water')) setCategory('Bills');
    }
  };

  return (
    <div style={{ 
      position: 'fixed',  top: 0, left: 0, right: 0, bottom: 0, 
      background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem'
    }} className="modal-overlay">
      <style dangerouslySetInnerHTML={{ __html: `
        @media (max-width: 768px) {
          .modal-content { 
            max-width: 100% !important; 
            width: 100% !important;
            height: 100% !important; 
            max-height: 100vh !important;
            border-radius: 0 !important;
            padding: 1.5rem !important;
            padding-bottom: env(safe-area-inset-bottom, 2rem) !important;
          }
          .modal-overlay { padding: 0 !important; }
        }
        .split-type-toggle:hover { opacity: 0.8; }
      `}} />
      <div className="glass modal-content" style={{ width: '100%', maxWidth: '500px', padding: '2.5rem', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', color: 'var(--text-muted)', background: 'none', padding: '0.5rem' }}>
          <X size={24} />
        </button>

        <h2 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>{editExpense ? 'Edit Expense' : 'Add Expense'}</h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Amount</label>
            <div style={{ position: 'relative' }}>
              <IndianRupee size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input type="number" step="any" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} required
                style={{ width: '100%', padding: '0.875rem 1rem 0.875rem 3rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--border-glass)', color: 'white', fontSize: '1.25rem', fontWeight: '600', outline: 'none' }} 
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Category</label>
              <div style={{ position: 'relative' }}>
                <select value={category} onChange={(e) => setCategory(e.target.value)}
                  style={{ 
                    width: '100%', 
                    padding: '0.875rem 2.5rem 0.875rem 1rem', 
                    borderRadius: 'var(--radius-sm)', 
                    background: 'rgba(255, 255, 255, 0.03)', 
                    border: '1px solid var(--border-glass)', 
                    color: 'white', 
                    outline: 'none', 
                    appearance: 'none',
                    cursor: 'pointer',
                    fontSize: '0.95rem'
                  }}>
                  {CATEGORIES.map(cat => <option key={cat} value={cat} style={{ background: '#16161a', color: 'white' }}>{cat}</option>)}
                </select>
                <Tag size={16} style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
                style={{ width: '100%', padding: '0.875rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--border-glass)', color: 'white', outline: 'none' }} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Note</label>
            <textarea placeholder="What was this for?" value={note} onChange={(e) => handleNoteChange(e.target.value)}
              style={{ width: '100%', padding: '0.875rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--border-glass)', color: 'white', fontSize: '1rem', outline: 'none', minHeight: '80px', resize: 'none' }} />
          </div>

          {/* Split Toggle */}
          <div style={{ padding: '1rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-glass)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isSplit ? '1.25rem' : '0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Users size={20} color="var(--accent-primary)" />
                <div>
                  <p style={{ fontWeight: '600' }}>Split this expense</p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Divide cost among multiple people</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsSplit(!isSplit)} style={{ color: isSplit ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                {isSplit ? <CheckSquare size={24} /> : <Square size={24} />}
              </button>
            </div>

            {isSplit && (
              <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: '1.25rem' }}>
                <div style={{ display: 'flex', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-sm)', padding: '0.25rem', marginBottom: '1.25rem' }}>
                  <button 
                    type="button" 
                    onClick={() => setSplitType('equal')}
                    style={{ 
                      flex: 1, padding: '0.5rem', borderRadius: '4px', fontSize: '0.8rem', fontWeight: '600',
                      background: splitType === 'equal' ? 'rgba(255,255,255,0.05)' : 'none',
                      color: splitType === 'equal' ? 'white' : 'var(--text-muted)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                    }}
                  >
                    <Divide size={14} /> Split Equally
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setSplitType('custom')}
                    style={{ 
                      flex: 1, padding: '0.5rem', borderRadius: '4px', fontSize: '0.8rem', fontWeight: '600',
                      background: splitType === 'custom' ? 'rgba(255,255,255,0.05)' : 'none',
                      color: splitType === 'custom' ? 'white' : 'var(--text-muted)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
                    }}
                  >
                    <Calculator size={14} /> Custom Split
                  </button>
                </div>

                <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>Participants</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: splitType === 'custom' ? '1.5rem' : '1rem' }}>
                  {people.length > 0 ? people.map(person => (
                    <button key={person.id} type="button" onClick={() => togglePerson(person.id)}
                      style={{ 
                        padding: '0.5rem 1rem', borderRadius: '20px', fontSize: '0.875rem',
                        background: selectedPeople.includes(person.id) ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.05)',
                        color: selectedPeople.includes(person.id) ? 'white' : 'var(--text-secondary)',
                        border: '1px solid var(--border-glass)', transition: 'all 0.2s'
                      }}>
                      {person.name}
                    </button>
                  )) : (
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No contacts found.</p>
                  )}
                </div>

                {splitType === 'custom' && selectedPeople.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    {selectedPeople.map(personId => {
                      const person = people.find(p => p.id === personId);
                      return (
                        <div key={personId} style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <span style={{ flex: 1, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{person?.name} pays</span>
                          <div style={{ position: 'relative', width: '120px' }}>
                            <IndianRupee size={12} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                            <input 
                              type="number" 
                              step="any"
                              value={customSplits[personId] || ''} 
                              placeholder="0.00"
                              onChange={(e) => handleCustomSplitChange(personId, e.target.value)}
                              style={{ width: '100%', padding: '0.5rem 0.5rem 0.5rem 1.75rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white', fontSize: '0.9rem', outline: 'none' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedPeople.length > 0 && amount && (
                   <div style={{ 
                     marginTop: '1rem', padding: '0.75rem', borderRadius: 'var(--radius-sm)', 
                     background: isInvalidCustom ? 'rgba(239, 68, 68, 0.05)' : 'rgba(16, 185, 129, 0.05)', 
                     border: isInvalidCustom ? '1px solid rgba(239, 68, 68, 0.1)' : '1px solid rgba(16, 185, 129, 0.1)' 
                   }}>
                     <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>{splitType === 'equal' ? 'Each person pays:' : 'Your remaining share:'}</p>
                     <p style={{ fontSize: '0.875rem', color: isInvalidCustom ? 'var(--error)' : 'var(--success)', fontWeight: '600' }}>
                       ₹{userShare.toFixed(2)}
                     </p>
                     {isInvalidCustom && (
                        <p style={{ fontSize: '0.65rem', color: 'var(--error)', marginTop: '0.25rem' }}>
                          Total of splits exceeds the expense amount!
                        </p>
                     )}
                   </div>
                )}
              </div>
            )}
          </div>

          <button type="submit" disabled={loading || isInvalidCustom} className="btn-primary" 
            style={{ width: '100%', padding: '1rem', marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
            {loading ? 'Saving...' : editExpense ? <><Save size={20} /> Update Expense</> : <><Plus size={20} /> Add Expense</>}
          </button>
        </form>
      </div>
    </div>
  );
}
