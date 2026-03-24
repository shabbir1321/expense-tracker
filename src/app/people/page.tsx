'use client';

import { useState, useEffect, useRef } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc, getDocs, orderBy, updateDoc } from 'firebase/firestore';
import { UserPlus, Trash2, Search, Phone, ChevronDown, ChevronUp, Share2, Receipt, ExternalLink, Edit2, X, Check, Send, Image as ImageIcon } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { toPng } from 'html-to-image';
import ShareableBill from '@/components/ShareableBill';

interface Person {
  id: string;
  name: string;
  phone?: string;
}

interface SplitDetail {
  id: string;
  expenseId: string;
  amount: number;
  status: string;
  createdAt: any;
  expenseNote?: string;
}

export default function PeoplePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editingContact, setEditingContact] = useState<Person | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [splits, setSplits] = useState<SplitDetail[]>([]);
  const [splitLoading, setSplitLoading] = useState(false);
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [sharingImage, setSharingImage] = useState<string | null>(null);
  const billRef = useRef<HTMLDivElement>(null);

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
      collection(db, 'people'),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const peopleData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Person[];
      setPeople(peopleData.sort((a,b) => a.name.localeCompare(b.name)));
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Fetch splits when a person is expanded
  useEffect(() => {
    if (!expandedId || !user) {
      setSplits([]);
      return;
    }

    setSplitLoading(true);
    const fetchSplits = async () => {
      try {
        const q = query(
          collection(db, 'splits'),
          where('userId', '==', user.uid),
          where('personId', '==', expandedId)
        );
        
        const snapshot = await getDocs(q);
        const splitData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as SplitDetail[];

        // Fetch user expenses for lookup
        const expensesQuery = query(collection(db, 'expenses'), where('userId', '==', user.uid));
        const expensesSnapshot = await getDocs(expensesQuery);
        const expensesLookup: { [id: string]: any } = {};
        expensesSnapshot.docs.forEach(doc => {
          expensesLookup[doc.id] = doc.data();
        });

        const enrichedSplits = splitData.map(split => ({
          ...split,
          expenseNote: expensesLookup[split.expenseId]?.note || expensesLookup[split.expenseId]?.category || 'Expense'
        }));

        setSplits(enrichedSplits.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
      } catch (error) {
        console.error('Error fetching splits history:', error);
      } finally {
        setSplitLoading(false);
      }
    };

    fetchSplits();
  }, [expandedId, user]);

  const handleAddPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !user) return;

    setAdding(true);
    let formattedPhone = newPhone;
    if (newPhone && !newPhone.startsWith('+')) {
      formattedPhone = '+91' + newPhone;
    }

    try {
      await addDoc(collection(db, 'people'), {
        userId: user.uid,
        name: newName,
        phone: formattedPhone,
        createdAt: serverTimestamp(),
      });
      setNewName('');
      setNewPhone('');
    } catch (error) {
      console.error('Error adding person:', error);
    } finally {
      setAdding(false);
    }
  };

  const handleDeletePerson = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this contact?')) return;
    try {
      await deleteDoc(doc(db, 'people', id));
      if (expandedId === id) setExpandedId(null);
    } catch (error) {
      console.error('Error deleting person:', error);
    }
  };

  const handleEditClick = (person: Person) => {
    setEditingContact(person);
    setEditName(person.name);
    setEditPhone(person.phone?.replace('+91', '') || '');
  };

  const handleUpdatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact || !editName || !user) return;

    setAdding(true);
    let formattedPhone = editPhone;
    if (editPhone && !editPhone.startsWith('+')) {
      formattedPhone = '+91' + editPhone;
    }

    try {
      await updateDoc(doc(db, 'people', editingContact.id), {
        name: editName,
        phone: formattedPhone,
        updatedAt: serverTimestamp(),
      });
      setEditingContact(null);
    } catch (error) {
      console.error('Error updating person:', error);
    } finally {
      setAdding(false);
    }
  };

  const handleShareWhatsApp = (person: Person, personSplits: SplitDetail[], totalOwed: number) => {
    const splitSummary = personSplits
      .filter(s => s.status === 'pending')
      .map(s => `- ${s.expenseNote}: ₹${s.amount}`)
      .join('\n');

    const message = `Hi ${person.name}, here are your pending split details:\n\n${splitSummary}\n\n*Total Pending: ₹${totalOwed.toLocaleString('en-IN')}*\n\nPlease settle them when you can. Thanks!`;
    const phone = person.phone?.replace('+', '') || '';
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleShareAsImage = async (person: Person, personSplits: SplitDetail[], totalOwed: number) => {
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
          
          await navigator.share({
            files: [file],
            title: 'Expense Bill',
            text: `Payment summary for ${person.name}`
          });
        } else {
          const link = document.createElement('a');
          link.download = `Bill-${person.name}.png`;
          link.href = dataUrl;
          link.click();
          alert('Image downloaded! You can now attach it to the WhatsApp chat.');
          window.open(`https://wa.me/${person.phone?.replace('+', '')}`, '_blank');
        }
      } catch (error) {
        console.error('Error sharing image:', error);
        alert('Failed to generate image. Please try text sharing.');
      } finally {
        setSharingImage(null);
      }
    }, 100);
  };

  const handleSettleSplit = async (splitId: string) => {
    try {
      await updateDoc(doc(db, 'splits', splitId), {
        status: 'settled',
        updatedAt: serverTimestamp()
      });
      setSplits(prev => prev.map(s => s.id === splitId ? { ...s, status: 'settled' } : s));
    } catch (error) {
      console.error('Error settling split:', error);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar />

        <main className="main-content" style={{ flex: 1, padding: '1rem', width: '100%' }}>
          <div className="container" style={{ padding: 0 }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', marginTop: '1rem' }}>
              <div>
                <h1 style={{ fontSize: '1.75rem' }}>People</h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Manage splitting contacts and view split history</p>
              </div>
            </header>

            <style dangerouslySetInnerHTML={{ __html: `
              @media (min-width: 769px) {
                .people-grid-responsive { grid-template-columns: 1.8fr 1fr !important; }
                main { padding: 2rem 3rem !important; }
                header h1 { font-size: 2.25rem !important; }
                header { margin-bottom: 3rem !important; margin-top: 0 !important; }
              }
              .contact-card { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
              .contact-card.expanded { grid-column: 1 / -1 !important; }
            `}} />

            <div className="responsive-grid responsive-grid-2" style={{ gap: '1.5rem' }}>
              {/* List Section */}
              <div className="glass" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <h3>Contacts</h3>
                  <div style={{ position: 'relative' }} className="desktop-only">
                    <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input 
                      type="text" 
                      placeholder="Search..." 
                      className="glass"
                      style={{ padding: '0.5rem 1rem 0.5rem 2.25rem', color: 'white' }}
                    />
                  </div>
                </div>

                {loading ? (
                  <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
                ) : people.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {people.map(person => {
                      const personSplits = expandedId === person.id ? splits : [];
                      const pendingSplits = personSplits.filter(s => s.status === 'pending');
                      const totalOwed = pendingSplits.reduce((sum, s) => sum + s.amount, 0);

                      return (
                        <div key={person.id} className={`glass contact-card ${expandedId === person.id ? 'expanded' : ''}`} 
                          style={{ padding: expandedId === person.id ? '1.25rem' : '1rem', position: 'relative', background: expandedId === person.id ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)', cursor: 'default' }}>
                          
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flex: 1 }}>
                              <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--accent-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '1rem' }}>
                                {person.name[0].toUpperCase()}
                              </div>
                              {editingContact?.id === person.id ? (
                                <form onSubmit={handleUpdatePerson} style={{ flex: 1, display: 'flex', gap: '0.5rem' }}>
                                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    <input 
                                      type="text" 
                                      value={editName} 
                                      onChange={e => setEditName(e.target.value)}
                                      placeholder="Name"
                                      required
                                      style={{ width: '100%', padding: '0.4rem 0.6rem', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-glass)', borderRadius: '4px', color: 'white', fontSize: '0.9rem' }}
                                    />
                                    <div style={{ position: 'relative' }}>
                                      <span style={{ position: 'absolute', left: '0.4rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.75rem' }}>+91</span>
                                      <input 
                                        type="tel" 
                                        value={editPhone} 
                                        onChange={e => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                        placeholder="Number"
                                        style={{ width: '100%', padding: '0.4rem 0.6rem 0.4rem 2rem', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-glass)', borderRadius: '4px', color: 'white', fontSize: '0.9rem' }}
                                      />
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    <button type="submit" style={{ color: 'var(--success)', background: 'rgba(16, 185, 129, 0.1)', padding: '0.4rem', borderRadius: '4px' }}>
                                      <Check size={16} />
                                    </button>
                                    <button type="button" onClick={() => setEditingContact(null)} style={{ color: 'var(--error)', background: 'rgba(239, 68, 68, 0.1)', padding: '0.4rem', borderRadius: '4px' }}>
                                      <X size={16} />
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <h4 style={{ fontSize: '1rem', margin: 0 }}>{person.name}</h4>
                                    {totalOwed > 0 && (
                                      <span style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--accent-primary)', fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 'bold' }}>
                                        ₹{totalOwed.toLocaleString('en-IN')}
                                      </span>
                                    )}
                                  </div>
                                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.2rem' }}>
                                    <Phone size={12} /> {person.phone || 'No phone'}
                                  </p>
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              {!editingContact && (
                                <button 
                                  onClick={() => handleEditClick(person)}
                                  style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
                                >
                                  <Edit2 size={18} />
                                </button>
                              )}
                              <button 
                                onClick={() => setExpandedId(expandedId === person.id ? null : person.id)}
                                style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)' }}
                              >
                                {expandedId === person.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                              </button>
                              <button 
                                onClick={() => handleDeletePerson(person.id)}
                                style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(239, 68, 68, 0.05)', color: 'var(--error)' }}
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </div>

                          {/* Expanded Content */}
                          {expandedId === person.id && (
                            <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-glass)', paddingTop: '1.5rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                                <h5 style={{ fontSize: '1rem', fontWeight: '600' }}>Split History</h5>
                              </div>

                              {splitLoading ? (
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Loading history...</p>
                              ) : personSplits.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                  {personSplits.map(split => (
                                    <div key={split.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)' }}>
                                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                        <div style={{ padding: '0.5rem', borderRadius: '8px', background: 'rgba(255,255,255,0.05)' }}>
                                          <Receipt size={18} color="var(--text-muted)" />
                                        </div>
                                        <div>
                                          <p style={{ fontSize: '0.95rem', fontWeight: '600' }}>{split.expenseNote}</p>
                                          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            {split.createdAt?.seconds ? new Date(split.createdAt.seconds * 1000).toLocaleDateString() : 'Recent'}
                                          </p>
                                        </div>
                                      </div>
                                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                        <div style={{ textAlign: 'right' }}>
                                          <p style={{ fontWeight: '800', fontSize: '1rem' }}>₹{split.amount.toLocaleString('en-IN')}</p>
                                          <p style={{ fontSize: '0.7rem', fontWeight: '700', color: split.status === 'pending' ? 'var(--accent-primary)' : 'var(--success)' }}>
                                            {split.status.toUpperCase()}
                                          </p>
                                        </div>
                                        {split.status === 'pending' && (
                                          <button 
                                            onClick={() => handleSettleSplit(split.id)}
                                            style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--success)', padding: '0.5rem 1rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '700', border: '1px solid rgba(16, 185, 129, 0.2)' }}
                                          >
                                            Received
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                  
                                  <div style={{ marginTop: '1rem', padding: '1.5rem', borderRadius: '16px', background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.1)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                      <div>
                                        <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Total Outstanding</p>
                                        <p style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--accent-primary)' }}>₹{totalOwed.toLocaleString('en-IN')}</p>
                                      </div>
                                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', position: 'relative' }}>
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setActiveShareId(activeShareId === person.id ? null : person.id);
                                          }}
                                          style={{ 
                                            width: '45px', 
                                            height: '45px', 
                                            borderRadius: '50%', 
                                            background: activeShareId === person.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.05)', 
                                            border: '1px solid var(--border-glass)', 
                                            color: 'white', 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            justifyContent: 'center',
                                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                            boxShadow: activeShareId === person.id ? '0 0 15px rgba(99, 102, 241, 0.4)' : 'none'
                                          }}
                                        >
                                          <Share2 size={20} style={{ transform: activeShareId === person.id ? 'scale(1.1)' : 'scale(1)' }} />
                                        </button>

                                        {/* Share Options Menu */}
                                        <div style={{ 
                                          display: 'flex', 
                                          gap: '0.6rem', 
                                          opacity: activeShareId === person.id ? 1 : 0,
                                          visibility: activeShareId === person.id ? 'visible' : 'hidden',
                                          transform: activeShareId === person.id ? 'scale(1)' : 'scale(0.9)',
                                          transformOrigin: 'right center',
                                          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                          background: 'rgba(20, 20, 25, 0.95)',
                                          padding: '0.25rem 0.6rem',
                                          borderRadius: '30px',
                                          border: '1px solid var(--border-glass)',
                                          position: 'absolute',
                                          right: '55px',
                                          whiteSpace: 'nowrap',
                                          zIndex: 10,
                                          boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
                                          backdropFilter: 'blur(10px)'
                                        }}>
                                          <button 
                                            onClick={() => {
                                              handleShareWhatsApp(person, personSplits, totalOwed);
                                              setActiveShareId(null);
                                            }}
                                            style={{ 
                                              display: 'flex', 
                                              alignItems: 'center', 
                                              gap: '0.5rem', 
                                              background: 'none', 
                                              border: 'none', 
                                              color: 'var(--text-primary)', 
                                              fontSize: '0.875rem',
                                              cursor: 'pointer',
                                              padding: '0.5rem'
                                            }}
                                          >
                                            <Send size={18} color="#25D366" />
                                            Text
                                          </button>
                                          <div style={{ width: '1px', background: 'var(--border-glass)', height: '1.5rem', alignSelf: 'center' }} />
                                          <button 
                                            onClick={() => {
                                              handleShareAsImage(person, personSplits, totalOwed);
                                              setActiveShareId(null);
                                            }}
                                            disabled={sharingImage === person.id}
                                            style={{ 
                                              display: 'flex', 
                                              alignItems: 'center', 
                                              gap: '0.5rem', 
                                              background: 'none', 
                                              border: 'none', 
                                              color: 'var(--text-primary)', 
                                              fontSize: '0.875rem',
                                              cursor: 'pointer',
                                              padding: '0.5rem'
                                            }}
                                          >
                                            <ImageIcon size={18} color="var(--accent-primary)" />
                                            {sharingImage === person.id ? '...' : 'Image'}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1.5rem' }}>No split history found.</p>
                              )}
                            </div>
                          )}

                          {/* Hidden Shareable Bill for capture */}
                          {sharingImage === person.id && (
                            <div style={{ position: 'fixed', left: '-9999px', top: 0 }}>
                              <ShareableBill 
                                personName={person.name}
                                phone={person.phone || ''}
                                splits={splits as any}
                                totalOwed={totalOwed}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                    <p style={{ fontSize: '0.875rem' }}>No contacts yet.</p>
                  </div>
                )}
              </div>

              {/* Add Form Section */}
              <div className="glass add-person-card" style={{ padding: '1.5rem', height: 'fit-content', order: -1 }}>
                <style dangerouslySetInnerHTML={{ __html: `
                  @media (min-width: 769px) { .add-person-card { order: 1 !important; } }
                `}} />
                <h3 style={{ marginBottom: '1.25rem', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <UserPlus size={18} /> New Contact
                </h3>
                <form onSubmit={handleAddPerson} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Name</label>
                    <input 
                      type="text" 
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      required
                      placeholder="Contact Name"
                      style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>Number</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.875rem' }}>+91</span>
                      <input 
                        type="tel" 
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="Mobile Number"
                        style={{ width: '100%', padding: '0.75rem 0.75rem 0.75rem 2.85rem', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'white' }}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn-primary" disabled={adding} style={{ width: '100%', padding: '0.875rem', marginTop: '0.5rem' }}>
                    {adding ? '...' : 'Add Contact'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
